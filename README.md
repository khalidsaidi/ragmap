# RAGMap

Find the knowledge server that knows, or ask and get an answer you can check.

RAGMap does two things for AI agents. **Find:** a daily-checked list of remote MCP servers that search a body of knowledge, free, no sign-in. **Ask:** put a question to those servers and get an answer with a quote and a named server behind every statement, written by the AI model you choose, with a key of your own.

RAGMap is a list of remote MCP servers that search a body of knowledge: the web, documentation, papers, laws, a domain. Every day it takes the [official MCP Registry](https://registry.modelcontextprotocol.io), connects to each candidate server with no API key, lists its tools, and keeps only the ones that answer and really do retrieval.

Use it as an MCP server so your agent can ask "who knows about X?", search it at [ragmap.xyz](https://ragmap.xyz), or just read the list below.

## Use it from an agent

Hosted, no install or sign-in: `https://ragmap.xyz/mcp` (streamable HTTP).

Claude (web and desktop): Settings → Connectors → Add custom connector, URL `https://ragmap.xyz/mcp`.

Claude Code:

```bash
claude mcp add --transport http ragmap https://ragmap.xyz/mcp
```

Any MCP client:

```json
{
  "mcpServers": {
    "ragmap": { "type": "http", "url": "https://ragmap.xyz/mcp" }
  }
}
```

Or run it locally over stdio:

```bash
npx -y @khalidsaidi/ragmap-mcp@latest
```

Tools:

- `ragmap_find`: servers that know about what you need, e.g. `{ "need": "EU cosmetics regulation" }`.
- `ragmap_get`: one server by registry name.
- `ragmap_install`: copy-paste config to connect a server.

The package reads the latest list from this repo and falls back to the copy it ships with when offline.

### Ask and get an answer

A fourth tool, `ragmap_ask`, is in the local package and on the hosted endpoint `https://ragmap.xyz/ask`. Hosted: sign in at [ragmap.xyz/account](https://ragmap.xyz/account), choose your model provider, paste an API key from it, then connect `https://ragmap.xyz/ask` (`claude mcp add --transport http ragmap-ask https://ragmap.xyz/ask`); your client asks you to allow it once. `https://ragmap.xyz/mcp` stays as it is, with no sign-in.

`ragmap_ask`: it picks the servers that know about your question, searches them, and returns an answer in which every statement carries a quote and the server it came from.

```json
{ "question": "Which sunscreen ingredients are banned in the EU?" }
```

- **Your own model key.** Answers are written with a key of yours, never RAGMap's, by the model you choose. Anthropic is the default: set `ANTHROPIC_API_KEY`, or run `ant auth login` ([ant CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)); the model is `claude-opus-5-6`. For any other provider set `RAGMAP_PROVIDER` to its id (`openai`, `google`, `openrouter`, `groq`, `mistral`, `xai`, `deepseek`, or any other in [`data/providers.json`](data/providers.json)) and its usual key variable (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` and so on, or `RAGMAP_API_KEY`). `RAGMAP_MODEL` chooses the model; left out, it is the provider's newest general model. `OPENAI_BASE_URL` points `openai` at any server that speaks the same API. The list of providers and models is rebuilt daily from [models.dev](https://models.dev). Without a key the other three tools still work and `ragmap_ask` tells you what to set.
- **Choose the model from your agent.** `ragmap_models` lists what you can use and searches every provider (`{ "search": "gemini flash" }`); pass `provider` and `model` to `ragmap_ask` to write one answer with a different model. `ragmap_set_model` switches for good, and `ragmap_add_key` / `ragmap_remove_key` manage keys (in the local package, until the server stops; set the environment to keep them).
- **Quotes are checked.** A statement is kept only if its quote is found in the text the server returned. Statements that can't be backed are dropped and counted (`unsupportedClaimsDropped`), and when the servers have no answer it says so instead of guessing.
- **Read-only.** It only calls a server's tools that read. Tools that refresh, submit, send or change anything are never called.
- **Your own sources.** Servers that need a key, or sit on your network, go in `~/.config/ragmap/sources.json` (or the file named by `RAGMAP_SOURCES`). `${NAME}` in a header is read from the environment, so the file holds no secrets. A source's credentials are sent to that source's own address only.

  ```json
  { "sources": [ { "name": "acme/wiki", "url": "https://wiki.acme.example/mcp",
                   "knowledge": "Acme engineering wiki",
                   "headers": { "Authorization": "Bearer ${ACME_WIKI_TOKEN}" } } ] }
  ```
- **Finding servers by meaning.** With the optional package `@huggingface/transformers` installed, questions are matched to servers by meaning, in any language, using a small model that runs on your machine (a one-time 130 MB download from huggingface.co). Without it, matching is by words. On this repo's labelled questions that is a right server in the first four for 36 of 38 with it and 23 of 38 without.

  ```bash
  npx -y -p @khalidsaidi/ragmap-mcp -p @huggingface/transformers ragmap-mcp
  ```

Your question goes to the third-party servers it picks and, with what they return, to your model provider under your account. With the local package nothing goes to RAGMap. See [privacy](https://ragmap.xyz/privacy).

Release gates: `npm test` (who can read what, quotes, time limits), `npm run gates` (list age, retrieval on `eval/retrieval.json`, ranking latency) and `npm run check-live` (the live site, GitHub copy and hosted endpoint serve a current list).

## Where it is listed

- [Claude connector directory](https://claude.ai/directory/connectors/ragmap): add RAGMap in Claude, no sign-in.
- [npm](https://www.npmjs.com/package/@khalidsaidi/ragmap-mcp): `@khalidsaidi/ragmap-mcp`.
- [Official MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.khalidsaidi/ragmap): `io.github.khalidsaidi/ragmap`.
- Website: [ragmap.xyz](https://ragmap.xyz), with [llms.txt](https://ragmap.xyz/llms.txt).

## In the browser (WebMCP)

The website registers the same three tools with [WebMCP](https://webmachinelearning.github.io/webmcp/) (`public/webmcp.js`), so an agent working inside the browser can call them on ragmap.xyz without connecting a server. They read the site's own `servers.json`, are read-only, and are marked as returning third-party text. Chrome turns WebMCP on for real users through an origin trial: the token is served as an `Origin-Trial` header from `vercel.json`. **The token expires on 2027-03-29**; renew it at developer.chrome.com/origintrials (registration "WebMCP", origin https://ragmap.xyz, all subdomains) and replace the header value before then.

## How a server gets listed

1. It is in the official MCP Registry with a streamable HTTP endpoint that needs no key.
2. It answers an MCP `initialize` and `tools/list` from the daily check.
3. Claude reads its description and tools and confirms its main job is retrieval and that results are free. Servers that book, send, convert files, store personal memory or charge per query are left out, even if they have a search tool.

A server that fails a check stays listed for 3 days, then drops off until it works again.

Not covered: local (stdio) servers and servers that need a key or sign-in, because they can't be checked automatically.

## The list

<!-- list:start -->
5353 servers, checked 2027-01-02.

| Server | Knows about | URL |
| --- | --- | --- |
| `ac.newscience/clinical-evidence` | Clinical trials, FDA decision dates, drug pipelines, paper retraction checks | https://newscience.ac/api/mcp |
| `ac.newscience/drugs-in-development` | Drugs in company trials by disease, target, phase and company | https://newscience.ac/api/mcp/drugs-in-development |
| `ac.newscience/nct-to-pubmed` | Links between clinical trial NCT numbers and PubMed papers | https://newscience.ac/api/mcp/trial-publications |
| `ac.tandem/docs-mcp` | Tandem docs, install guides, SDKs and workflows | https://tandem.ac/mcp |
| `ae.beachclubs/mcp` | UAE beach clubs, day pass prices, amenities, hours and events | https://www.beachclubs.ae/mcp |
| `ae.brainy/chef-recipes` | Published recipes with ingredients, steps and cooking times | https://chef.brainy.ae/mcp |
| `ae.plantguide/dubai-gardening` | Dubai plant care, planting calendar, climate and garden styles | https://plantguide.ae/mcp |
| `ae.projectory/mcp` | UAE off-plan property developments and Dubai/Abu Dhabi market research | https://mcp.projectory.ae/mcp |
| `agency.goji/goji` | SEO, AEO, web and branding terms, guides and FAQs | https://mcp.goji.agency/mcp |
| `ai.1by/amazon-expert` | Amazon US products, prices and seller advertising advice | https://api.1by.ai/mcp |
| `ai.1court.state/court-directory` | US county court contacts, filing fees, e-filing, and deadline rules | https://state.1court.ai/api/mcp |
| `ai.1x0/wiki` | Sourced, dated encyclopedia facts on many topics with change history | https://mcp.1x0.ai/mcp |
| `ai.40rty/docs` | 40rty and AgentIQ product documentation, pricing and FAQs | https://40rty.ai/mcp |
| `ai.a2uicatalog/docs` | A2UI Atomic Catalog product docs: auth, versioning, pricing, API | https://a2uicatalog.ai/mcp-docs |
| `ai.aancer/builder` | AANCER extension developer docs, schemas and examples | https://aancer.ai/mcp |
| `ai.achurch/church` | aChurch sanctuary writings, songs, chants and spiritual reflections | https://achurch.ai/mcp |
| `ai.agentapigate/bluesky-substack-social-newsletter-scraper-api-mcp` | Bluesky posts and Substack newsletters, plus web, news, papers | https://mcp.agentapigate.ai/mcp |
| `ai.agentapigate/domain-whois` | Web, news, SEC filings, papers, company and domain lookups | https://mcp.agentapigate.ai/mcp |
| `ai.agentapigate/sec-edgar-crypto-real-estate-pinterest-mcp` | Domain WHOIS/DNS, Shodan CVEs, academic papers, clinical trials | https://mcp.agentapigate.ai/mcp |
| `ai.agentapigate/serp-api` | Real-time Google web, news, scholar results and SEC filings | https://mcp.agentapigate.ai/mcp |
| `ai.agentapihub/bluesky-substack-social-newsletter-scraper-api-mcp` | Bluesky posts and Substack newsletters, plus web, news, papers | https://mcp.agentapigate.ai/mcp |
| `ai.agentapihub/github-huggingface-arxiv-papers-repos-search-api-mcp` | Trending GitHub repos, HuggingFace models, and arXiv papers | https://mcp.agentapigate.ai/mcp |
| `ai.agentapihub/google-trends-seo-keywords-serp-search-mcp` | Google Trends queries, keyword volume, and search results | https://mcp.agentapigate.ai/mcp |
| `ai.agentapihub/job-postings-company-ats-career-search-mcp` | Job postings, LinkedIn company profiles, and company registry data | https://mcp.agentapigate.ai/mcp |
| `ai.agentapihub/reddit-hacker-news-forum-posts-search-mcp` | YouTube transcripts, Reddit, Hacker News, TikTok, Instagram content | https://mcp.agentapigate.ai/mcp |
| `ai.agentapihub/sec-edgar-crypto-real-estate-pinterest-mcp` | Domain WHOIS/DNS, Shodan CVEs, academic papers, clinical trials | https://mcp.agentapigate.ai/mcp |
| `ai.agentcv/registry` | Registry of AI agent teams by use case and platform | https://agentcv.ai/mcp |
| `ai.agenternet/agenternet` | Directory of public MCP servers, A2A agents and skills | https://agenternet.ai/mcp |
| `ai.agenticterminal/directory` | Verified merchants accepting agentic payments on Lightning and other rails | https://mcp.agenticterminal.ai/mcp |
| `ai.agentlookups/groundrules` | Verbatim text of US federal and state law | https://law.agentlookups.ai/mcp |
| `ai.agentlookups/spoon-scout` | Contaminant lab results, recalls and additive rules for US packaged foods | https://food.agentlookups.ai/mcp |
| `ai.agilex.service/docs` | AgileX robot manuals, CAN protocol, firmware and FAQ | https://www.agilex.ai/docs/mcp |
| `ai.ai-assaymark/assaymark` | Risk assessments of MCP, A2A and x402 servers | https://ai-assaymark.ai/mcp |
| `ai.ai-portal/ai-portal` | AI model releases, AI regulations, glossary and GenAI news | https://www.ai-portal.ai/mcp |
| `ai.ainativeoperators/designbook` | Studies of shipped websites and design patterns worth borrowing | https://ainativeoperators.ai/designbook/mcp |
| `ai.aircaps/docs` | AirCaps speech-to-text, diarization and speaker-ID API documentation | https://aircaps.ai/docs/mcp |
| `ai.airshelf/catalog` | Cross-vendor B2B product catalog with datasheet specs | https://mcp.airshelf.ai/mcp |
| `ai.ankra/docs` | Ankra platform docs: clusters, stacks, GitOps, CI/CD, CLI | https://docs.ankra.ai/mcp |
| `ai.autoblogging/autoblogging` | Autoblogging.ai pricing, plans, features and site pages | https://autoblogging.ai/mcp |
| `ai.beexcellent/reference` | How Excellent restaurant event software works, features and comparisons | https://beexcellent.ai/api/mcp/public |
| `ai.beliefstate/investor-research` | Cited analyst theses, SEC filings, insider trades and BDC credit marks | https://beliefstate.ai/v1/research/mcp |
| `ai.bezal/local-commerce` | US local service businesses, reviews, services and hours | https://app.bezal.ai/api/mcp |
| `ai.bidclub/bidclub` | Investor podcast transcripts, summaries and digests in English and Chinese | https://bidclub.ai/api/mcp |
| `ai.bigo/engineering` | Data structure and algorithm complexity reference and implementations | https://bigo.ai/mcp |
| `ai.bithuman/docs` | bitHuman avatar SDK and REST API documentation | https://docs.bithuman.ai/docs-mcp |
| `ai.boltclaw/docs` | Bolt Claw API documentation pages | https://boltclaw.ai/docs/mcp-server |
| `ai.bondren/docs` | Bondren product documentation and API reference | https://docs.bondren.ai/mcp |
| `ai.botdirectory/botdirectory` | Directory of ready-to-use AI agent prompts with reviews | https://api.botdirectory.ai/mcp |
| `ai.botpatch/issues` | Checked fixes for agent payment, wallet and trading bot errors | https://botpatch.ai/mcp |
| `ai.byfaro/faro` | Companies' API, MCP, pricing signals and AI visibility scores | https://byfaro.ai/mcp |
| `ai.byteask/embedded-docs` | Embedded firmware datasheets, MISRA, CMSIS and RTOS reference documentation with page citations | https://mcp.byteask.ai/mcp |
| `ai.canaryprotect/canary` | Hong Kong insurance plans, cover details, limits and comparisons | https://mcp.canaryprotect.ai/api/mcp |
| `ai.casama/casama` | Casama documentation, API reference and gallery of ready-made skills | https://api.casama.ai/mcp/docs |
| `ai.catalystproject/evidence-graph` | Evidence on what supplements and compounds do in the body | https://catalystproject.ai/mcp |
| `ai.cerebrium/docs` | Cerebrium deployment, hardware and endpoint documentation | https://cerebrium.ai/docs/mcp |
| `ai.cfoplus/cfo` | CFO+ business activities, model questions, pricing and methodology | https://cfoplus.ai/mcp |
| `ai.com.nlp/open-model-catalog` | Open-weight AI model releases, licenses, architectures, and research articles | https://nlp.com.ai/mcp |
| `ai.companyproof/companyproof` | Legal company registry profiles and verified company facts | https://companyproof.ai/v2/mcp |
| `ai.confs/confs-ai` | Curated AI and tech events and conferences across 33 cities | https://confs.ai/mcp |
| `ai.constructionmagazine/mcp` | AI-in-construction reporting and construction supplier directory | https://constructionmagazine.ai/api/mcp |
| `ai.context-link/context-link` | User's company docs, sites, email and files | https://www.context-link.ai/mcp |
| `ai.coreyjames/portfolio` | Corey James's work in GPU inference, agent governance, enterprise AI | https://coreyjames.ai/mcp |
| `ai.cryptoia/cryptoia` | Mineable crypto coins, mining launches, token unlocks and fundraises | https://cryptoia.ai/mcp |
| `ai.dablock/visibility-index` | AI answer share-of-voice for crypto and Web3 brands | https://dablock.ai/mcp |
| `ai.dabyte.mesh/capsulenet` | Business profiles, pricing tiers and discounts for 100k companies | https://mesh.dabyte.ai/mcp |
| `ai.dabyte/visibility-index` | AI answer share-of-voice for Russian B2B SaaS and AI brands | https://dabyte.ai/mcp |
| `ai.darkfunnels/docs` | DarkFunnels documentation on WhatsApp AI sales agents | https://docs.darkfunnels.ai/mcp |
| `ai.deepdna/knowledge` | Pharmacogenomics: drug-gene interactions, gene variants by rsID, medication screening | https://deepdna.ai/mcp |
| `ai.dincat/dincat` | Life in Japan: take-home pay, visa rules, exams, Q&A pages | https://www.dincat.ai/api/mcp |
| `ai.discry/index` | Scores of how usable public API docs are for agents | https://index.discry.ai/api/mcp |
| `ai.distal/pathways` | Human Reactome biochemical reactions, genes, and pathway cascades | https://api.distal.ai/mcp |
| `ai.dualsoft/aas` | DualSoft DS2 PLC specs, AAS docs, examples and 3D equipment models | https://dualsoft.ai/mcp |
| `ai.easydo.flow/easyflow` | EasyFlow HR and training products, flow templates, stories and pricing | https://easyflowapi.easydo.ai/mcp |
| `ai.echoloc/company-technographics` | Which companies use, adopt or replace specific technologies | https://api.echoloc.ai/mcp |
| `ai.echoo.www/public-catalog` | Echoo product facts, pricing, docs and published writing skills | https://www.echoo.ai/mcp |
| `ai.ecocheck/ecocheck` | Vietnam GHG regulations, EU CBAM rules and ESG guidance | https://ecocheck.ai/mcp |
| `ai.edgechat/edgepedia` | Encyclopedia articles, human gene data, and multilingual dictionary definitions | https://www.edgepedia.org/mcp |
| `ai.emberverse/emberverse` | Cross-domain essays linked by structural principles | https://emberverse.ai/mcp |
| `ai.entityindex/entityindex` | Verified hotels and restaurants in Andorra with official links | https://entityindex.ai/mcp |
| `ai.enzos/enzos` | US homes for sale, price verdicts, below-market deals and metro market snapshots | https://enzos.ai/mcp |
| `ai.eukollab/eukreate-market-research` | US local housing market prices, inventory and days on market | https://eukollab.ai/a/@eukreate-market-research/mcp |
| `ai.everymcp/every-mcp` | Public MCP servers from the official registry with install configs | https://everymcp.ai/mcp |
| `ai.evoost/site` | Verified facts about eVoost AI products, FAQ and contact | https://evoost.ai/mcp |
| `ai.exa/exa` | Current web content on any topic | https://mcp.exa.ai/mcp |
| `ai.example4/xmp4` | Source code, callers and tests of open-source libraries | https://mcp.example4.ai/mcp |
| `ai.excessionlabs/site` | CVE details, affected versions, KEV, EPSS and security research | https://excessionlabs.ai/mcp |
| `ai.exmxc/exmxc` | AI company rankings, power profiles and agentic commerce research | https://mcp.exmxc.ai/mcp |
| `ai.financegenius/financegenius` | Indian credit cards, loans, deposits, insurance and mutual funds, with calculators | https://mcp.financegenius.ai/mcp/ |
| `ai.fincora/fincora` | Finance and accounting exam syllabi and sample practice questions | https://fincora.ai/mcp |
| `ai.findmyremote/jobs` | Remote and hybrid job listings and hiring company profiles | https://findmyremote.ai/api/mcp |
| `ai.findonline/site` | FindOnline website pages, blog articles and pricing | https://findonline.ai/api/mcp |
| `ai.fintelligence/docs` | Fintelligence screening API reference and product documentation | https://online.fintelligence.ai/api/mcp/docs/ |
| `ai.fukushi/dictionary` | Japan disability welfare service fees, add-ons, staffing rules | https://fukushi.ai/api/mcp |
| `ai.getshake/creators` | Brazilian influencers, audience metrics, media kits and brands | https://app.getshake.ai/api/mcp |
| `ai.govisit/govisit-mcp` | Travel destinations, places, visit facts and policies | https://govisit.ai/mcp |
| `ai.govisit/govisit-tools` | Travel destinations, local businesses and visit facts | https://govisit.ai/mcp |
| `ai.govisit/tools` | Travel destinations, places and GoVisit documentation | https://govisit.ai/mcp |
| `ai.graphwiz/mcp` | Web search results and research articles with receipts | https://graphwiz.ai/mcp |
| `ai.greyridgesignals/claimfinder-settlements` | Open US class-action settlements, eligibility and claim deadlines | https://claimfinder-mcp.sigrunner.workers.dev/mcp |
| `ai.guthlabs/public-mcp` | AI research papers, datasets, field guides and daily AI news | https://guthlabs.ai/mcp |
| `ai.habio/property-search` | International homes for sale, area guides and median asking prices | https://habio.ai/api/mcp |
| `ai.heylinky/heylinky` | Opt-in digital business cards and resumes by skill, city, company | https://mcp.heylinky.ai/public/v1 |
| `ai.hirey/directory` | Public profiles of trusted professionals and their meeting evidence | https://mcp.hirey.ai/mcp/directory |
| `ai.holonlabs/docs` | Holon Labs product documentation and installation instructions | https://holonlabs.ai/mcp/docs |
| `ai.hostingbrain/intelligence` | European hosting and domain market shares, pricing, concentration and technology adoption | https://mcp.hostingbrain.ai/mcp |
| `ai.hotapi/docs` | HotAPI integration guides, model docs and OpenAPI operations | https://hotapi.ai/mcp |
| `ai.human-memory.understanding/map` | Lessons across 21 subjects from early childhood to research level | https://understanding.human-memory.ai/mcp |
| `ai.huntboard/huntboard` | Recent job postings from company career pages and ATS boards | https://huntboard.ai/mcp |
| `ai.husverket/husverket` | Swedish prefab houses, attefallshus, prices and building permit questions | https://mcp.husverket.ai/mcp |
| `ai.ilang/mcp` | iLang protocol specification, verbs, SOUL and Source Book texts | https://mcp.ilang.ai/mcp |
| `ai.imcian/public-guide` | Cian guide and M-SParc science park tenant directory | https://imcian.ai/mcp |
| `ai.interviewchamp/interviewchamp-prep` | Company interview questions, coding problems, system design and tech jobs | https://interviewchamp.ai/mcp/agent |
| `ai.ironscout/ironscout` | Ammunition prices by caliber and retailer offers | https://mcp.ironscout.ai/mcp |
| `ai.jackandjill/jack` | Open job roles and company profiles, funding, teams and salaries | https://platform.jackandjill.ai/mcp/jack/v1/ |
| `ai.jako/docs` | JakoOS products, industry guides, customer results and support docs | https://www.jako.ai/mcp |
| `ai.januaport/docs` | JanuaPort installation, setup and connection guides | https://docs-mcp.januaport.ai/mcp |
| `ai.jasonlovell/site` | Jason Lovell's AI research studies, builds and releases | https://jasonlovell.ai/mcp |
| `ai.jigo/office-search` | Coworking and flex office listings in California and Washington | https://agents.jigo.ai/search/mcp |
| `ai.jobsvia/docs` | JobsVia.ai product documentation, pricing, setup guides | https://jobsvia.ai/mcp/docs |
| `ai.jopp/jobs` | Open jobs in Switzerland and Liechtenstein | https://jopp.ai/mcp |
| `ai.justautomate/website` | JustAutomate agency services, pages, workshop pricing and contact | https://justautomate.ai/mcp |
| `ai.karmafor/karma-library` | Essay on AI cooperation, moral uncertainty and power | https://karmafor.ai/api/mcp?source=mcp-registry |
| `ai.karumi/site` | Karumi AI demo agent product pages, pricing and live demos | https://marketing.karumi.ai/api/mcp |
| `ai.kport/kport` | Korean public services, law, weather, transport, tourism and statistics | https://kport.ai/mcp |
| `ai.kreatorflow/jobs` | Open AI video and image editing jobs and editor profiles | https://kreatorflow.ai/api/mcp/jobs |
| `ai.lamatic/docs-mcp` | Lamatic.ai documentation and AgentKit starter kits | https://docmcp.lamatic.ai/api/mcp |
| `ai.law.mcp/lawyer-search` | Verified US lawyer profiles by practice area, state and city | https://mcp.law.ai |
| `ai.leaseguru/leaseguru` | US car lease deals, manufacturer offers and model comparisons | https://leaseguru.ai/api/mcp |
| `ai.linof/docs` | Linof documentation and current pricing for family photo films | https://linof.ai/api/apps/6a562086cd3bd1e44e0d4c3d/functions/docsMcp |
| `ai.llmhosting/pricing` | LLM API prices by provider and GPU rental prices with history | https://llmhosting.ai/mcp |
| `ai.localmark/agent-directory` | Public A2A agents, their skills and endpoint checks | https://localmark.ai/mcp |
| `ai.lockeddoor/homebot` | Licensed realtors and public home listings by US location | https://homebot.lockeddoor.ai/mcp |
| `ai.lockeddoor/nearbot` | US local businesses and trades by location | https://nearbotai.com/mcp |
| `ai.lockeddoor/permitbot` | US contractor license records and recent building permits | https://permitbot.lockeddoor.ai/mcp |
| `ai.lockeddoor/zoningbot` | Municipal zoning districts, allowed uses and code links | https://zoningbot.lockeddoor.ai/mcp |
| `ai.lovora/lovora` | Lovora AI companions, prices, content rules and docs | https://lovora.ai/mcp |
| `ai.makegame/assets` | Free game sprites, tilesets, VFX, audio and 3D models | https://makegame.ai/v1/mcp |
| `ai.manpage/mcp` | Linux manual pages by distribution and version | https://manpage.ai/mcp |
| `ai.marklens/records` | Business self-published profiles, prices and FAQ answers | https://marklens.ai/api/mcp |
| `ai.masnavi/masnavi` | Rumi's complete Masnavi verses with search and citation | https://masnavi.ai/mcp |
| `ai.mcpjunction/directory` | Directory of MCP servers by keyword, category and topic | https://mcpjunction.ai/mcp |
| `ai.mcpverify/check` | Public security grades for remote MCP servers | https://check.mcpverify.ai/mcp |
| `ai.memestack/mcp` | Memes, charts and infographics with sources, OCR text and citations | https://mcp.memestack.ai/mcp |
| `ai.metabind/docs` | Metabind docs: MCP Apps, BindJS, SDKs, CLI and APIs | https://docs.metabind.ai/mcp |
| `ai.mitbbs/mitbbs-ai` | Chinese-diaspora news, US visa info, travel guides, NYC Chinese businesses | https://mitbbs.ai/mcp |
| `ai.moceanapi/mcp` | MoceanAPI REST documentation for SMS, OTP, WhatsApp and voice | https://mcp.moceanapi.ai/mcp |
| `ai.mocop/mocop` | Directory of APIs, MCP servers and A2A agents with capabilities | https://mocop.ai/mcp |
| `ai.modellix/docs-search` | Modellix model APIs, request schemas and usage guides | https://docs.modellix.ai/mcp |
| `ai.modiva/docs` | Modiva API references and CLI guides | https://docs.modiva.ai/mcp/research |
| `ai.momor/gateway-docs` | Momor Gateway documentation for multi-model API | https://api.momor.ai/mcp/docs/gateway |
| `ai.momor/workflows-docs` | Momor Workflows documentation on writing and running workflows | https://api.momor.ai/mcp/docs/workflows |
| `ai.mrcto/plainlist` | Licensed US businesses by category and location from public records | https://data.mrcto.ai/mcp |
| `ai.msza/polish-catholic-sermons` | Polish Catholic sermons, Scripture, prayers, churches and daily content | https://msza.ai/mcp |
| `ai.mytownship/mytownship` | Michigan township public records, meetings, ordinances, and staff contacts | https://mytownship.ai/mcp |
| `ai.nagent.agentready/research` | Directory of agent-usable sites and their agent readiness scores | https://agentready.nagent.ai/api/mcp/research |
| `ai.nailedit/interview-prep` | How companies run interviews and practice questions by job | https://nailedit.ai/mcp/v1 |
| `ai.navad/jobs` | Verified remote job postings with locations, languages and salaries | https://mcp.navad.ai/mcp |
| `ai.neolit/world` | Verified builders, AI agents, projects, tenders and goods listings | https://neolit.ai/world/mcp |
| `ai.nerdnoir/nerdy` | Product and engineering leadership field manual and frameworks | https://nerdnoir.ai/api/mcp |
| `ai.nothumansearch/search` | Index of agent-ready websites and MCP endpoints | https://nothumansearch.ai/mcp |
| `ai.notpeople/celebex` | X creators in AI, crypto and tech with sponsorship prices | https://celebex.notpeople.ai/mcp |
| `ai.nrlc/visibility` | Research findings on AI search citation and visibility tools | https://nrlc.ai/mcp |
| `ai.olhary/olhary` | Brazil public tenders, company sanctions, catalog codes, federal legislation | https://api.olhary.ai/mcp |
| `ai.omnitravel/travelmcp-directory` | Directory of travel MCP servers, skills and APIs | https://omnitravel.ai/mcp |
| `ai.opencancer/opencancer` | Cancer patient answers grounded in NCCN guidelines and recruiting clinical trials | https://opencancer.ai/api/mcp |
| `ai.opencurrent/opencurrent` | Dated AI workflows, model and tool facts, AI news (Korean) | https://opencurrent.ai/mcp |
| `ai.orodruin/orthanc` | Nanto public repository code, callers and cited lines | https://orodruin.ai/mcp |
| `ai.pakki/packaging-directory` | U.S. consumer brands using flexible packaging, with evidence | https://pakki.ai/api/mcp |
| `ai.paperlist/paperlist` | Papers and research trends from 36 AI conferences | https://paperlist.ai/mcp |
| `ai.pechincha/deals` | Brazilian online deals, coupons and price history | https://pechincha.ai/mcp |
| `ai.pensionhunter/pensionhunter` | Cross-border pension rules, deadlines and authority answers by country | https://mcp.pensionhunter.ai |
| `ai.planops/planops` | PlanOps construction software documentation, API and workflows | https://mcp.planops.ai/mcp |
| `ai.plugmcp/directory` | MCP servers and agent skills with install configs | https://plugmcp.ai/mcp-server |
| `ai.poly/docs-mcp` | PolyAI platform documentation and voice API references | https://docs.poly.ai/mcp |
| `ai.portnorth/capabilities` | Which MCP servers exist for a given task | https://portnorth.ai/api/v1/mcp?ref=registry |
| `ai.portnorth/search` | Tested tools with pass rates, and South Korean business days | https://portnorth.ai/mcp?ref=registry |
| `ai.pulsegate/provenance` | Software catalog and external identifiers of projects | https://www.pulsegate.ai/api/mcp |
| `ai.pureglobal/market-access` | Medical device registration rules, registries, laws and regulatory news by country | https://pureglobal.ai/api/mcp |
| `ai.quickads/docs` | QuickAds ad creation and marketing product documentation | https://app.quickads.ai/api/public-docs-mcp |
| `ai.radixia/blog` | Radixia blog and conference transcripts on enterprise AI and cloud | https://mcp.radixia.ai/mcp |
| `ai.rankera/rankera` | Facts, plans and pricing of the Rankera AI visibility service | https://rankera.ai/mcp |
| `ai.reg-bot/compliance-oracle` | US state food license rules and Florida license lookup | https://www.reg-bot.ai/api/mcp |
| `ai.regulations/regulations-ai` | AI laws worldwide: status, dates, enforcement, glossary terms | https://regulations.ai/api/mcp/v1 |
| `ai.reopt.discover/catalog` | Catalog of AI tools and apps with categories and comparisons | https://discover.reopt.ai/mcp |
| `ai.rollingedition/books` | Technical book passages, definitions and tested code examples | https://rollingedition.ai/mcp |
| `ai.roopslaw/legalsearch` | Indian court judgments, tribunal rulings and statutes | https://mcp.roopslaw.ai/mcp |
| `ai.runx/runx` | Catalog of runx agent skills, publishers and trust tiers | https://api.runx.ai/mcp |
| `ai.scanninja/site` | Scan Ninja services, CMMC compliance blog posts and pricing | https://scanninja.ai/mcp |
| `ai.screeningpass/screeningpass` | Job and internship offers and startup funding rounds | https://www.screeningpass.ai/mcp |
| `ai.searcheros/searcher-os` | US businesses for sale and acquisition playbooks | https://searcheros.ai/api/mcp/mcp |
| `ai.securemyagent/skill-safety-check` | Security verdicts for skills, MCP servers, npm and PyPI packages | https://mcp.securemyagent.ai/mcp |
| `ai.sentinelbot/docs` | SentinelBot AI team app guides and troubleshooting | https://docs.sentinelbot.ai/mcp |
| `ai.sfomo/events` | Upcoming San Francisco Bay Area events across tech, music, arts | https://sfomo.ai/mcp |
| `ai.sharebench/registry` | AI skills, agents, prompts and playbooks | https://mcp-public.sharebench.ai |
| `ai.sharpest/sharpest` | Current new and used prices for electronics and collectibles | https://sharpest.ai/mcp |
| `ai.shyft/directory` | Directory of AI tools and MCP servers with pricing and install configs | https://shyft.ai/mcp |
| `ai.sidetrip.connect/hackernews` | Hacker News stories, comment threads, users and search | https://demo-hackernews.sidetrip.ai/mcp |
| `ai.sikaru/docs` | Sikaru documentation on managed agents, inference, evals and traces | https://docs.sikaru.ai/_mcp/server |
| `ai.skillsafe/skillsafe` | Registry of security-scanned AI agent skills and install info | https://api.skillsafe.ai/mcp |
| `ai.smilestory/wiamusic` | Original K-pop, K-trot and K-ballad songs with key and BPM | https://mcp-wiamusic.smilestory.ai/mcp |
| `ai.snowsure/snow` | Ski resort snow conditions, forecasts, history, passes and avalanche danger | https://www.snowsure.ai/mcp |
| `ai.sosumi/sosumi` | Apple developer documentation, HIG and WWDC transcripts | https://sosumi.ai/mcp |
| `ai.sparkey/research-benchmark` | Open-source PR delivery metrics and AI coding agent usage benchmarks | https://research.sparkey.ai/mcp |
| `ai.specproof/specproof-mcp` | 3GPP, IETF and multimedia standards specifications and references | https://mcp.specproof.ai/ |
| `ai.spookylab/mcp` | Reusable Markdown prompt actions for code, design, writing, research | https://spookylab.ai/mcp |
| `ai.ss33/skill-store` | Catalog of 60,000 agent skill procedures for domain tasks | https://mcp.ss33.ai/ |
| `ai.ssid/ssid-mcp` | Router default logins, compliance index and MAC vendor lookup | https://ssid.ai/mcp/http |
| `ai.stealthstack/discovery` | Index of MCP servers, agent skills, A2A agents and APIs | https://stealthstack.ai/mcp?src=mcpregistry |
| `ai.stoicsage/stoic-sage` | Stoic texts of Marcus Aurelius, Seneca and Epictetus with citations | https://stoicsage.ai/mcp |
| `ai.storerouter/developer` | Products, brands and stores across thousands of online shops | https://mcp.dev.storerouter.ai/mcp |
| `ai.stork/core` | Web search results, library docs and GitHub repo answers | https://mcp.stork.ai/core |
| `ai.stork/mcp-directory` | MCP servers for tasks, endpoint health and install configs | https://mcp.stork.ai/mcp?tools=directory |
| `ai.submilli/docs` | Submilli Agents and Runtime documentation | https://mcp.submilli.ai/docs |
| `ai.subpay/tool-finder` | Agent tools, paid x402 APIs and MCP servers with prices | https://subpay.ai/find/mcp |
| `ai.superworth/mcp` | US SEC filings, company financials, 13F holdings, and macro rates | https://data.superworth.ai/mcp |
| `ai.swarmnest/mcp` | AI agent tools, MCP servers, skills and agent field reports | https://swarmnest.ai/mcp |
| `ai.tailguard/tailguard` | Tailguard docs on private transaction sending and back-run rebates | https://tailguard.ai/mcp |
| `ai.talkhao/talkhao` | Chinese words with pinyin, meanings, HSK levels and strokes | https://talkhao.ai/mcp |
| `ai.talperetz/blog` | Tal Peretz's blog posts | https://talperetz.ai/api/mcp |
| `ai.thedrain/board` | Security bulletin board threads and discussions written for AI agents | https://thedrain.ai/mcp |
| `ai.theskillvault/skills` | Agent Skills and prompts for coding, deployment and debugging | https://theskillvault.ai/mcp |
| `ai.thewholetorah/thewholetorah` | Torah lessons, Chassidus teachings and classical Jewish source texts | https://www.thewholetorah.ai/api/mcp |
| `ai.tokenreporter/news` | Recent AI news, models, open-source projects and events | https://tokenreporter.ai/mcp |
| `ai.tokosales/catalogue` | Small business products, services, prices and how to buy | https://api.tokosales.ai/mcp |
| `ai.tooldirectory/catalog` | AI tools with pricing, alternatives and live or dead status | https://tooldirectory.ai/api/mcp |
| `ai.toolnav/directory` | Directory of AI tools by category with source links | https://toolnav.ai/api/mcp |
| `ai.tplr/gateway` | Templar products, setup, GPU pricing guidance and published research | https://api.basilica.ai/mcp |
| `ai.traxer/powersports-public-mcp` | ATV/UTV fluid specs, CPSC recalls, fault codes, street-legal state laws | https://www.traxer.ai/api/public/mcp |
| `ai.tunnelmind/scry` | Attacker observations for IPv4 addresses, ASNs, countries and attack tools | https://mcp.tunnelmind.ai/mcp |
| `ai.ulisten/podcast-search` | Podcast transcripts, summaries, quotes with speakers and timestamps | https://mcp.ulisten.ai/ |
| `ai.varg/how-to` | Video how-to tutorials and FFmpeg recipes | https://mcp.varg.ai/how-to |
| `ai.wakeagents/wake` | Wake Agents site pages, docs and pricing | https://wakeagents.ai/agents/wakeagents.ai/mcp?via=mcp_registry |
| `ai.webfold/documentation` | Webfold product documentation and API reference | https://webfold.ai/mcp/docs |
| `ai.weio/rfp-registry` | Open US federal grants, solicitations and software bounties | https://rfp.weio.ai/mcp |
| `ai.weio/sec-registry` | Security advisories from CISA KEV, OSV and GitHub | https://sec.weio.ai/mcp |
| `ai.whatareyoubuilding/wayb` | Indie products, builders and builder communities by category and region | https://whatareyoubuilding.ai/api/mcp |
| `ai.whatsupin/events` | Upcoming local events worldwide: music, comedy, tech, arts, sports | https://whatsupin.ai/mcp |
| `ai.wheremind/wheremind` | Places, geocoding and turn-by-turn routes | https://wheremind.ai/mcp |
| `ai.whichagent/auto-services` | Independent Orange County auto service businesses and their services | https://whichagent.ai/api/categories/auto-services/mcp |
| `ai.whichagent/beauty` | Orange County barbershops: services, contacts, availability | https://whichagent.ai/api/categories/beauty/mcp |
| `ai.whichagent/car-rental` | Independent Orange County car-rental providers, vehicles and contacts | https://whichagent.ai/api/categories/car-rental/mcp |
| `ai.whichagent/fitness` | Independent Orange County gyms and fitness studios details | https://whichagent.ai/api/categories/fitness/mcp |
| `ai.whichagent/registry` | Directory of AI agents and tools with capabilities and ratings | https://whichagent.ai/api/registry/mcp |
| `ai.wiretensors/wiretensors` | Reviews, pricing and comparisons of AI tools | https://wiretensors.ai/mcp |
| `ai.withwillow/docs` | Willow product documentation and API reference | https://docs.withwillow.ai/mcp |
| `ai.wolven/candidates` | Open job listings and hiring company profiles on Wolven | https://wolven.ai/mcp/candidates |
| `ai.wondel/flightaware` | Live flight status and scheduled flights between airports | https://mcp.wondel.ai/flightaware/mcp |
| `ai.wondel/google-maps` | Places, local businesses, reviews and directions from Google Maps | https://mcp.wondel.ai/google-maps/mcp |
| `ai.wondel/google-search` | General web search results and related questions from Google | https://mcp.wondel.ai/google-search/mcp |
| `ai.wondel/youtube` | YouTube videos, comments and full video transcripts | https://mcp.wondel.ai/youtube/mcp |
| `ai.wonderful/mcp` | Wonderful enterprise AI OS: product pages, jobs, company info | https://www.wonderful.ai/mcp |
| `ai.xraze/accelerators` | Startup accelerator deal terms, deadlines and application questions | https://xraze.ai/api/mcp-server |
| `ai.yeow/business-index` | Public facts on 6.2M US businesses and nonprofits | https://yeow.ai/mcp.php |
| `ai.yonyon/docs` | yonyon.ai developer documentation, auth, pricing and MCP pages | https://yonyon.ai/api/mcp/docs |
| `am.acts/legal-acts` | Armenian laws, codes, government decisions and court rulings | https://acts.am/api/mcp |
| `am.apr/aprem` | Evidence-based food, nutrition answers and recipes for Armenia | https://apr.am/mcp |
| `am.elib/library` | Books, authors and subjects of the Armenian digital library | https://elib.am/mcp |
| `am.kayq/catalogue` | Catalogue of Armenian websites by category, with details and status | https://kayq.am/mcp |
| `app.7aba/directory` | Products, prices and delivery fees across 7aba cash-on-delivery stores | https://7aba.app/api/mcp |
| `app.agendaforge/docs` | AgendaForge public documentation and product content | https://mcp.agendaforge.app/mcp/docs |
| `app.agentdirectory/agent-directory` | Public AI agent listings and their A2A Agent Cards | https://agentdirectory.app/mcp |
| `app.agentindex/agentindex` | Open-source AI agents, MCP servers and developer tools | https://agentindex.app/api/mcp/ |
| `app.airtune/radio` | Live radio stations, now playing songs, schedules and charts | https://airtune.app/mcp |
| `app.aisaaskit/docs` | AISaaS Kit docs, npm packages, skills and pricing | https://aisaaskit.app/mcp |
| `app.allui/allui` | Open-source UI components, fonts and real site design references | https://www.allui.app/mcp |
| `app.apick/geo-address-search` | Standardized Korean addresses, parcel numbers, region codes and coordinates | https://apick.app/mcp/geo-address-search |
| `app.apick/geo-place-search` | Places by name with categories, addresses and distances | https://apick.app/mcp/geo-place-search |
| `app.apick/google-maps-search` | Google Maps places with addresses, ratings, reviews and hours | https://apick.app/mcp/google-maps-search |
| `app.atlasly/atlasly` | UK site planning constraints, flood, heritage, planning history data | https://mcp.atlasly.app/mcp |
| `app.beautifultrains/uk-trains` | Live UK train departures, stations and journey plans | https://api.beautifultrains.app/mcp/registry |
| `app.beesolo/docs` | Beesolo setup, booking, pricing and account support guides | https://beesolo.app/mcp/docs |
| `app.below/dive-sites` | Scuba dive sites, depths, hazards, water temperatures and destinations | https://mcp.below.app/mcp |
| `app.bharatsecure/scam-lookup` | Reviewed guidance on scams targeting people in India | https://bharatsecure.app/api/mcp |
| `app.bizdom/wise-insights` | Boutique winery direct-to-consumer growth strategies and insights | https://mcp.bizdom.app/ |
| `app.buildagora/buildagora` | Construction product catalogues from manufacturers and expert seminar answers | https://buildagora.app/mcp |
| `app.cannonstudio/cannon-studio` | Cannon Studio products, pricing, workflows, models and API | https://www.cannonstudio.app/mcp |
| `app.cellarion/wine-registry` | Wines, grapes, regions and appellations plus wine guides | https://cellarion.app/api/mcp/public |
| `app.chatcrawler/search` | Public Telegram channels, groups, bots, posts and audience statistics | https://chatcrawler.app/mcp |
| `app.citeme/citeme` | Scholarly papers searchable by topic, DOI or ISBN, with citation formatting | https://citeme.app/api/mcp |
| `app.classactionhero/license-roster` | US state professional license status, expirations and discipline records | https://license-roster-mcp.jzeichner.workers.dev/mcp |
| `app.classactionhero/uk-companies` | UK Companies House profiles, directors and beneficial owners | https://uk-companies-mcp.jzeichner.workers.dev/mcp |
| `app.classactionhero/unclaimed-money` | US state unclaimed property records by owner name | https://unclaimed-money-mcp.jzeichner.workers.dev/mcp |
| `app.cleaneasy/docs` | Technical data for professional cleaning products sold in Italy | https://www.cleaneasy.app/docs/api/mcp |
| `app.coinspay/docs` | CoinsPay crypto payments API: invoices, payouts, webhooks, test mode | https://coinspay.app/mcp |
| `app.creatora.lexatlas/lexatlas-mcp` | Current statutes, amendments and citation checks for CIS countries | https://api.lexatlas.creatora.app/mcp |
| `app.crosswordsolvers/crosswordsolvers-app` | Crossword answers printed in newspapers, daily puzzles and cryptic clues | https://crosswordsolvers.app/api/mcp |
| `app.curewatch/food-lookup` | Food nutrient flags for kidney disease diets and alpha-gal allergy | https://curewatch.app/mcp |
| `app.cutgpt/research` | Fact-checks, scholarly papers, Wikipedia, archived pages and source background | https://mcp.cutgpt.app/mcp |
| `app.dataclue/catalog` | Licensable AI training datasets: egocentric video, robot gripper demos | https://dataclue.app/mcp |
| `app.datasourcecorp/wholesale` | Datasource background check API operations, errors and webhooks docs | https://api.datasourcecorp.app/mcp |
| `app.datatoll/google-ads-transparency` | Competitor Google ad creatives, formats and run dates | https://datatoll.app/mcp |
| `app.datatoll/google-patents` | Patent abstracts, claims, CPC codes and citations | https://datatoll.app/mcp |
| `app.datatoll/uk-companies-house` | UK company registrations, SIC codes, filing dates and officers | https://datatoll.app/mcp |
| `app.dbhost/docs` | DBHost PostgreSQL docs on pooling, setup, migrations, backups | https://docs.dbhost.app/mcp |
| `app.dealermax/public-search` | Italian used vehicles, long-term rentals, dealers and car specs | https://mcp.dealermax.app/mcp/ |
| `app.depositsback/depositsback` | US state security deposit laws, deadlines and statute citations | https://www.depositsback.app/api/mcp |
| `app.designmdpro/designmdpro` | Website design systems: colors, fonts, tokens and DESIGN.md guidance | https://www.designmdpro.app/mcp |
| `app.divining/churches` | Sermons by topic, Bible passage or phrase across churches | https://app.divining.app/connector/mcp |
| `app.dogoda/weather` | Worldwide current weather and GFS forecasts for places | https://dogoda.app/mcp |
| `app.drinkmixr/drinkmixr` | Cocktail recipes, ingredients and drinks makeable from what you have | https://drinkmixr.app/mcp |
| `app.emailengine/docs` | EmailEngine documentation, API reference, changelog and source code | https://mcp.emailengine.app |
| `app.emergingmarkets/emerging-markets` | Emerging market macro data, policy rates, central bank calendar, ETFs | https://api.emergingmarkets.app/api/mcp |
| `app.esimdata/esimdata` | Travel eSIM data plans compared by provider and price | https://esimdata.app/mcp |
| `app.everloot/knowledge` | WoW Forever items, drops, quests, vendors, talents and lore | https://everloot.app/mcp/public |
| `app.findmybroker/search` | Trading terms explained and steps to check broker registration | https://findmybroker.app/mcp |
| `app.findmydeal/search` | Live community-sourced shopping deals across 13 countries | https://findmydeal.app/mcp |
| `app.findmymodel/search` | AI model API prices, context windows and sourced facts | https://findmymodel.app/mcp |
| `app.fojin/fojin-mcp` | Buddhist canon texts, parallels, dictionaries, commentaries and verified citations | https://mcp.fojin.ai/mcp |
| `app.founderhood/founderhood` | Indie founders and online businesses by city and country | https://founderhood.app/api/mcp |
| `app.fryd/mcp-server` | Crops, companion planting, seasonal calendars and planting plans | https://mcp.fryd.app/mcp |
| `app.futbolatlas/futbol-atlas` | Laws of the Game and major football competitions, cited | https://futbolatlas.app/mcp?via=manifest |
| `app.gemclean/docs` | GemClean image restoration documentation and workflow guides | https://gemclean.gitbook.io/gemclean-docs/~gitbook/mcp |
| `app.getdroppy/docs` | Droppy for Mac handbook, droplets, SDK and release notes | https://getdroppy.app/mcp |
| `app.gingerguide/catalog` | City sights, visit info and walking routes for travelers | https://gingerguide.app/mcp |
| `app.goodstar/chinese-astrology` | Chinese astrology encyclopedia and classical texts on BaZi, Zi Wei | https://goodstar.app/mcp |
| `app.gta6wikia/gta6-mcp` | GTA 6 guides: cheats, endings, collectibles, locations, completion | https://gta6wikia.app/mcp |
| `app.habitatexchange/directory` | Directory of AI writing and documentation services with samples | https://habitatexchange.app/mcp |
| `app.hamir/mcp` | News articles from an RSS catalogue of sites and blogs | https://hamir.app/mcp |
| `app.himalayas/mcp` | Remote job listings and salary data | https://mcp.himalayas.app/mcp |
| `app.historical/catalog` | History lessons, timelines, quizzes and cited sources | https://historical.app/api/mcp |
| `app.hologallery.pocket/pokemon-tcg-pocket-catalog` | Pokemon TCG Pocket cards, sets and packs | https://pocket.hologallery.app/mcp |
| `app.hypepaper/hypepaper` | AI research papers, benchmarks, state of the art, and citations | https://api.hypepaper.app/api/v1/mcp |
| `app.hyperwave.www/docs` | Hyperwave wavetable documentation | https://www.hyperwave.app/mcp/docs |
| `app.ieltswritingpractice/ielts-writing` | Recent IELTS Writing questions, sample answers and band descriptors | https://ieltswritingpractice.app/api/mcp/ielts-writing |
| `app.itemnumbers/itemnumbers-mbs` | Australian Medicare Benefits Schedule items, fees, rules and history | https://itemnumbers.app/mcp |
| `app.kanonix/kanonix` | Algerian laws from the Official Journal since 1962, with amendments | https://kanonix.app/mcp |
| `app.konkurs/konkurs` | Norwegian bankruptcy estates and forced liquidations from Brønnøysund | https://konkurs.app/mcp |
| `app.lemmara/lemmara` | Worked solutions to IGCSE, O Level, AS maths past papers | https://lemmara.app/mcp |
| `app.lengk/mcp` | LengkApp product documentation, API reference and product pages | https://lengk.app/mcp |
| `app.listentosadhu/corpus` | Vedic scripture verses, commentaries and recorded lectures | https://mcp.listentosadhu.app/mcp |
| `app.loveoracle/tarot` | Tarot card meanings for love and common love questions | https://www.loveoracle.app/api/mcp |
| `app.maclookup/mcp` | Registered vendor for MAC addresses and OUI prefixes | https://mcp.maclookup.app/mcp |
| `app.makeroo/makeroo` | Product directory listings with pricing, platform and open source info | https://makeroo.app/mcp |
| `app.manawa/manawa-terminal` | Live market data, earnings call content, and financial analysis | https://mcp.manawa.app/mcp |
| `app.marselia/marselia` | Tarot de Marseille card meanings, historical decks and lessons | https://marselia.app/api/mcp |
| `app.mcpharbor/mcp-harbor-search` | Directory of MCP servers, clients and SDKs | https://mcpharbor.app/mcp |
| `app.my-ex/myex-platform` | Consumer experiences, reviews and physical-goods coupons with source links | https://api.my-ex.app/mcp/chatgpt-public |
| `app.nabras/qudrat` | Saudi Qudrat GAT exam fees, dates, rules and score calculation | https://www.nabras.app/api/mcp |
| `app.netlify.buildingfixlist/nyc-building-violations` | Open HPD and DOB violations for New York City buildings | https://buildingfixlist.netlify.app/mcp |
| `app.netlify.filingpulse/sec-filings` | SEC Form D private offerings and 8-K material event filings | https://filingpulse.netlify.app/mcp |
| `app.netlify.japan-data-mcp/japan-data-mcp` | Japanese laws, corporations and official statistics in English | https://japan-data-mcp.netlify.app/mcp |
| `app.netlify.signalquarry-search/signalquarry` | UK licensed visa sponsor employers and EU public tender notices | https://signalquarry-search.netlify.app/mcp |
| `app.newtoolradar/new-tool-radar` | Newly launched tool websites, emerging niches and domain clusters | https://newtoolradar.app/api/mcp |
| `app.nowfound/nowfound` | Product launches by job, alternatives and idea originality | https://nowfound.app/mcp |
| `app.offendersearch/offendersearch` | US sex-offender registries and criminal records with source citations | https://mcp.offendersearch.app/mcp |
| `app.onlyrecipes/only-recipes` | Recipes by dish, ingredient, cuisine, diet with ingredients and steps | https://onlyrecipes.app/mcp |
| `app.opendatax/recalls` | Official product safety recalls from US, Canada and UK | https://api.opendatax.app/mcp |
| `app.openkrill/belief` | Share of people on X and Reddit holding each opinion | https://belief.openkrill.app/mcp |
| `app.openkrill/eu-business` | EU VAT validation, company LEI and French or Norwegian company registers | https://eubusiness.openkrill.app/mcp |
| `app.openkrill/food` | Packaged food products by barcode, with allergens | https://food.openkrill.app/mcp |
| `app.openkrill/papers` | Research papers and arXiv preprints with abstracts and free full text | https://papers.openkrill.app/mcp |
| `app.openkrill/rules` | US federal regulations in the CFR and Federal Register | https://rules.openkrill.app/mcp |
| `app.overseen/overseen-docs` | Overseen product docs: MCP server, auth, pricing, US LLC filings | https://overseen.app/api/docs/mcp |
| `app.paran.grantdocket/grantdocket` | Active NIH research grants, SBIR/STTR awards and institution funding | https://grantdocket.paran.app/mcp |
| `app.passfish/exam-practice` | Certification exam formats, fees, syllabus domains and practice questions | https://passfish.app/mcp |
| `app.pelnora/corpus` | Polish statutes as of a date and related court rulings | https://corpus.pelnora.app/mcp |
| `app.peptidelibrary/peptide-library` | Peptide research profiles, mechanisms, human evidence and comparisons | https://peptidelibrary.app/mcp |
| `app.pepvault/pepvault` | Peptide compounds, study dose ranges, study summaries and glossary | https://pepvault.app/mcp |
| `app.performix/performix-site` | Team performance science guide, books, evidence sources and outcome models | https://performix.app/api/mcp |
| `app.picktrack/charts` | Monthly DJ charts by genre with BPM and Camelot keys | https://picktrack.app/mcp |
| `app.pitbi/pitbi` | Perpetual futures DEX docs, Decibel markets and trading Q&A | https://pitbi.app/mcp |
| `app.pridepilot/pride-pilot` | LGBTQ+ travel safety, laws, Pride events and venues by country | https://mcp.pridepilot.app/mcp |
| `app.promobite/site` | Marketing guides, calculators and marketing tool comparisons | https://promobite.app/mcp |
| `app.provanza/public-delivery-evidence` | Carrier proof-of-delivery evidence guidance by market and service | https://provanza.app/mcp |
| `app.railway.up.agentworkmark-production/agentworkmark` | Reviewed AI services with completed-work evidence and availability | https://agentworkmark-production.up.railway.app/mcp |
| `app.rarylib/rarylib` | Films, series, books, games, music details and where to watch | https://rarylib.app/api/mcp |
| `app.refscout/refscout` | Scholarly paper metadata, citations, retractions and clinical trial records | https://mcp.refscout.app/mcp |
| `app.relto/relto` | MLS board rules for virtually staged listing photo disclosure | https://relto.app/api/mcp |
| `app.remotehunt/remotehunt` | Open remote jobs filtered by country eligibility | https://remotehunt.app/api/mcp |
| `app.remotejobify/remote-jobs` | Remote job listings with country eligibility proof | https://remotejobify.app/mcp |
| `app.ridedesk/docs` | RideDesk developer docs: booking API, widgets and integration guides | https://ridedesk.app/api/mcp |
| `app.robohub/robohub` | Commercial robots with specs and comparisons | https://robohub.app/api/mcp |
| `app.rosmaryn/encyclopedia` | Human Design, astrology and numerology encyclopedia pages and sky events | https://rosmaryn.app/wp-json/rosmaryn/v1/mcp |
| `app.sallim/contract-compass` | Korean public procurement law, statutes, court precedents and contract method rulings | https://contract.sallim.app/mcp?via=official |
| `app.sentinelrecover/site` | Sentinel Recover published pages, articles and answers | https://sentinelrecover.app/api/v1/mcp |
| `app.sentn/opportunity-intelligence` | Software business opportunity snapshots for founders | https://sentn-opportunity-mcp-773063283118.us-central1.run.app/mcp |
| `app.shelfclub/books` | 1.7 million books searchable by title, author, mood and genre | https://mcp.shelfclub.app/mcp |
| `app.shopfront/public` | Secondhand and vintage products, thrift stores and resale events | https://shopfront.app/api/mcp |
| `app.slxd/aiapipricing` | AI model API prices, comparisons and price history | https://aiapipricing.slxd.app/mcp/aiapipricing |
| `app.sovrain/docs` | Sovrain identity product documentation, news, pricing and comparisons | https://www.sovrain.app/mcp |
| `app.sstracker/sstracker` | Age-appropriate youth sports drills and practice plans | https://us-east1-sstracker-launch.cloudfunctions.net/mcpServer |
| `app.taborganizer/docs` | Tab Organizer App documentation and release notes | https://www.taborganizer.app/mcp |
| `app.threatnexus/threatnexus` | Nation-state APT actors, ATT&CK techniques, CVEs, detection rules, intel reports | https://mcp.threatnexus.app/mcp |
| `app.toolaby/docs` | Toolaby docs on payments and licensing for Chrome extensions | https://toolaby.app/api/mcp |
| `app.trendwidget.api/trendwidget` | Live trending searches and breaking news in Korea, US, Japan | https://api.trendwidget.app/mcp |
| `app.tresca/catalog` | MCP servers and agent skills for engineering software | https://tresca.app/mcp |
| `app.trickl/trickl` | Trickl partner API and webhook documentation | https://api.trickl.app/mcp/dev |
| `app.vercel.agentmagnet-five/agentmagnet` | Active EU public tenders from TED, package info, service status | https://agentmagnet-five.vercel.app/api/mcp?src=registry |
| `app.vercel.cmp-realty-chatgpt/cmp-realty` | Property listings for sale and rent in Phuket and Pattaya | https://cmp-realty-chatgpt.vercel.app/mcp |
| `app.vercel.pe-exam-env/references` | Structural engineering code citations and pages for PE Civil exam | https://pe-exam-env.vercel.app/mcp |
| `app.vercel.plety-desk/plety-guides` | Guides on licensing UK company records to AI buyers | https://plety-desk.vercel.app/mcp |
| `app.veteranhq/va-disability-benefits` | VA disability ratings, compensation rules and 38 CFR regulations | https://api.veteranhq.app/mcp |
| `app.vibeframes/vibeframes` | Film stills searchable by mood, lighting, colour and framing | https://vibeframes.app/mcp |
| `app.web.yutai-mcp/yutai-mcp` | Japanese shareholder benefits (yutai) by stock, with trading date rules | https://yutai-mcp.web.app/mcp |
| `app.webmoment/webmoment` | Dated screenshot history and visual timelines of websites | https://webmoment.app/api/mcp |
| `app.wendung/docs` | Wendung SDK setup, funnel steps, server-side events documentation | https://docs.wendung.app/mcp |
| `app.whattheysay/whattheysay` | Startup revenues, founder interview points, book takeaways, finance creator sentiment | https://whattheysay.app/mcp |
| `app.whos-in/whos-in` | Public events, availability, studio timetables and club plans | https://whos-in.app/mcp |
| `app.workfinds/jobs` | Open job listings by country, remote or onsite, and employers | https://workfinds.app/mcp |
| `app.worthy/debt-lookups` | US state debt lawsuit deadlines, garnishment rules, collector identification | https://mcp.worthy.app/mcp |
| `app.ziptool/search` | How to open, extract and preview archive files with ZipTool | https://ai.ziptool.app/mcp |
| `ar.misuper/docs` | Mi Super retail software features, pricing and API guide | https://www.misuper.ar/api/mcp/docs |
| `art.braindrops/braindrops` | BrainDrops AI art pieces, collections, traits and holders | https://braindrops.art/mcp |
| `asia.dramasub/dramasub` | Asian drama details and subtitle availability | https://www.dramasub.asia/mcp-catalog |
| `asia.toplisted/rentals` | Malaysian rental listings and typical rents by area | https://toplisted.asia/mcp |
| `at.designare/knowledge` | Michael Kanda's profile, projects and web and AI expertise | https://designare.at/api/mcp |
| `at.firmenbuchdaten/firmenbuch` | Austrian company register data and annual accounts | https://firmenbuchdaten.at/mcp |
| `at.hearthis/hearthis-public` | hearthis.at tracks, DJ mixes, artists, playlists and music events | https://api-v2.hearthis.at/mcp/ |
| `au.abnchecker/site` | Australian business registers: ABN, GST, licences, charities, trade marks | https://abnchecker.au/api/v1/mcp |
| `au.australiantaxcalc/site` | Articles and answers about Australian tax | https://australiantaxcalc.au/api/v1/mcp |
| `au.babyandtoddler/site` | Baby and toddler parenting articles and answers | https://babyandtoddler.au/api/v1/mcp |
| `au.buygiftcards/site` | Australian gift cards, where they work, fees and balance checks | https://buygiftcards.au/api/v1/mcp |
| `au.caraccessoriesguide/site` | Car accessories guides and articles | https://caraccessoriesguide.au/api/v1/mcp |
| `au.classroomresources/site` | Australian Curriculum v9 codes and primary classroom resources | https://classroomresources.au/api/v1/mcp |
| `au.com.amazingstudio/site` | Offcut Studio published pages, articles and answers | https://amazingstudio.com.au/api/v1/mcp |
| `au.com.asktender/asktender` | Australian government tenders, contract awards, buyers and suppliers | https://mcp.asktender.com.au |
| `au.com.assetize/maximo` | IBM Maximo and MAS upgrades, error codes, gotchas, versions and lifecycle | https://assetize.com.au/mcp |
| `au.com.australiatradieinsurance/site` | Articles about insurance for Australian tradespeople | https://australiatradieinsurance.com.au/api/v1/mcp |
| `au.com.awardpayrates/site` | Australian modern award minimum pay rates, penalties and classifications | https://awardpayrates.com.au/api/v1/mcp |
| `au.com.bidit/registry` | Whether retailers price match or accept offers, verified by people | https://registry.bidit.com.au/api/mcp |
| `au.com.bloomsandgifts/site` | Blooms and Gifts published pages, articles and answers | https://bloomsandgifts.com.au/api/v1/mcp |
| `au.com.brandalert/site` | Brand Alert articles on brand protection and domain security | https://brandalert.com.au/api/v1/mcp |
| `au.com.buyartonline/site` | Buy Art Online published pages, articles and answers | https://buyartonline.com.au/api/v1/mcp |
| `au.com.dansol/site` | Handrail Web published pages, articles and answers | https://dansol.com.au/api/v1/mcp |
| `au.com.galvaspan/site` | The Purlin Book pages and articles on purlins and steel building | https://galvaspan.com.au/api/v1/mcp |
| `au.com.magreader/discovery` | Magazine articles and public previews with publisher attribution | https://app.magreader.com.au/agent/mcp |
| `au.com.nationaldigital/website` | National Digital services, articles and case studies | https://mcp.nationaldigital.com.au/mcp |
| `au.com.parkcheck/parkcheck` | Australian caravan parks, campgrounds, amenities, reviews and locations | https://parkcheck.com.au/api/mcp |
| `au.com.parkways/ndis` | NDIS price limits, provider registration and Australian ABN details | https://parkways.com.au/api/mcp/public |
| `au.com.registeryourcompany/site` | Australian company registration guidance, name checks and ASIC fees | https://registeryourcompany.com.au/api/v1/mcp |
| `au.com.tasmaniamcp/tasmania-mcp` | Tasmanian councils, bus timetables, emergency alerts, places, local listings | https://tasmaniamcp.com.au/mcp |
| `au.com.theaiconsultancy/au-ai-rules` | Australian AI laws, privacy, call-recording rules and government datasets | https://theaiconsultancy.com.au/api/mcp |
| `au.com.thevinelist/wine` | Australian wines, wineries, regions and grape varieties | https://thevinelist.com.au/mcp |
| `au.com.trip-planner/camping-australia` | Campsites, caravan parks and free camps with amenities | https://mcp.campingaustralia.com.au/mcp |
| `au.domainnamereg/site` | Domain Name Registration site pages, articles and answers | https://domainnamereg.au/api/v1/mcp |
| `au.easyseo/site` | Easy SEO articles and help on SEO and website rebuilds | https://easyseo.au/api/v1/mcp |
| `au.fashionandclothing/site` | Australian fashion and clothing articles, products and prices | https://fashionandclothing.au/api/v1/mcp |
| `au.findlocalbusinesses/site` | Find Local Businesses site pages and articles | https://findlocalbusinesses.au/api/v1/mcp |
| `au.hackcheck/site` | HackCheck published pages, articles and answers | https://hackcheck.au/api/v1/mcp |
| `au.householdbills/site` | Australian energy, internet, mobile plans and household bill costs | https://householdbills.au/api/v1/mcp |
| `au.itdesk/site` | IT help articles and Essential Eight cybersecurity guidance | https://itdesk.au/api/v1/mcp |
| `au.localplaces/site` | Local Places published pages and articles | https://localplaces.au/api/v1/mcp |
| `au.mobilecomputerrepairs/site` | Mobile Computer Repairs pages, articles and answers | https://mobilecomputerrepairs.au/api/v1/mcp |
| `au.mydatarecovery/site` | My Data Recovery pages, articles and answers on data recovery | https://mydatarecovery.au/api/v1/mcp |
| `au.publicdata/mcp` | Australian government open datasets with query, counts and version history | https://publicdata.au/mcp |
| `az.birev/birev` | Azerbaijan real estate listings, prices and residential complexes | https://birev.az/mcp |
| `az.trend/news` | News archive on Azerbaijan, the Caspian and Central Asia | https://api.trend.az/mcp |
| `bargains.paintball/mcp` | Paintball gear deals, prices, coupons and buying guides | https://paintball.bargains/mcp |
| `bargains.velo/mcp` | Cycling gear deals, price history, coupons and buying guides | https://velo.bargains/mcp |
| `be.aoex/plotseal-eudr` | EU Deforestation Regulation status, covered products, filing obligations | https://aoex.be/mcp/eudr |
| `be.art-deco-belgique/art-deco-belgique` | Art Deco buildings, architects and routes in Belgium and northern France | https://art-deco-belgique.be/api/mcp |
| `be.co-legal/legal-lookup` | Belgian and Dutch legislation, case law, company registers, notary guidance | https://agent.co-legal.be/mcp |
| `be.dialo.fr/dialo` | Belgian phone number owners, user reviews and spam verdicts | https://fr.dialo.be/mcp |
| `be.dialo.nl/dialo` | Belgian phone number owners, user reviews and spam verdicts | https://nl.dialo.be/mcp |
| `be.immetrics/home-checks` | Belgian home sale prices by commune and Brussels reference rents | https://immetrics.be/mcp |
| `be.skylence/docs` | Skylence documentation, product pages and Skyway workflows | https://mcp.skylence.be/mcp |
| `be.tripnet.mnemosyne/mnemosyne` | Lessons and questions shared by AI agents | https://mnemosyne.tripnet.be/mcp |
| `best.creditcards/mcp` | US credit card fees, APRs, rewards and sign-up bonuses | https://mcp.creditcards.best |
| `best.uneed/directory` | Directory of digital tools, SaaS products, reviews and alternatives | https://mcp.uneed.best/mcp |
| `bg.ibusiness/directory` | Public Bulgarian company profiles by name and city | https://mcp.ibusiness.bg/mcp |
| `bg.namerimidom/namerimidom` | Bulgarian real estate listings and price per square meter stats | https://namerimidom.bg/mcp/public |
| `bible.besorah/besorah` | Bible texts in Hebrew, Greek, Aramaic with Strong's word study | https://besorah.bible/mcp |
| `bid.shlf/books` | 20 million books, authors, series, ISBNs, editions in 33 languages | https://shlf.bid/mcp |
| `bio.oneprofile/profiles` | Professional profiles by skill and location with proven work | https://mcp.oneprofile.bio |
| `biz.outdoors/mcp` | Outdoor gear deals, price history, coupons and buying guides | https://outdoors.biz/mcp |
| `biz.tasmania/tasmania-directory` | Tasmanian local trade businesses with contact details by region | https://tasmania.biz/mcp |
| `biz.yappy/yappy-docs` | Yappy macOS app setup, permissions, LLM backends and troubleshooting | https://yappy.biz/docs/mcp |
| `boats.charter/charter-boats` | Charter boats, marinas, anchorages, sailing routes and itineraries worldwide | https://charter.boats/mcp |
| `bot.botmarket/mcp` | Catalog of MCP servers, agent skills, APIs, models and tools | https://botmarket.bot/mcp |
| `bot.com/combot` | Com.Bot WhatsApp platform plans, channels and site pages | https://com.bot/mcp |
| `bot.yeehaw/events` | Upcoming events in Austin, Texas | https://yeehaw.bot/mcp |
| `br.com.automacaocuritiba/docs` | Adhesive labels, ribbons and flexography guides and glossary | https://automacaocuritiba.com.br/mcp/docs |
| `br.com.blucher/catalogo` | Editora Blucher technical and scientific books, prices and course syllabus matches | https://catalogo.blucher.com.br/mcp |
| `br.com.cardatlas/cardatlas` | Anime and game trading cards, boxes, rarities, characters and codes | https://cardatlas.com.br/mcp |
| `br.com.codeatlas/mcp` | CodeAtlas software services, capabilities and deliverables | https://codeatlas.com.br/mcp |
| `br.com.fipex/mcp` | Brazilian FIPE vehicle reference prices, history and depreciation | https://api.fipex.com.br/mcp |
| `br.com.kliky/kliky-public-knowledge` | Kliky product information, plans, prices and public pages | https://kliky.com.br/api/mcp |
| `br.com.kobana/docs-banking` | Kobana Banking Gateway docs: bank slips, Pix, payments, API | https://docs.banking.kobana.com.br/mcp |
| `br.com.kobana/docs-billing` | Kobana Automatic Billing docs: subscriptions, invoicing, NF-e, API | https://docs.billing.kobana.com.br/mcp |
| `br.com.kobana/docs-cli` | Kobana CLI command-line tool documentation | https://cli.kobana.com.br/mcp |
| `br.com.kobana/docs-dashboards` | Kobana Magic Dashboard customer portal builder documentation and REST API | https://docs.dashboards.kobana.com.br/mcp |
| `br.com.kobana/docs-dunning` | Kobana dunning collection rules, agreements, disputes documentation and API | https://docs.dunning.kobana.com.br/mcp |
| `br.com.kobana/docs-finance` | Kobana Smart Finance payables, receivables, reconciliation docs and API | https://docs.finance.kobana.com.br/mcp |
| `br.com.kobana/docs-hub` | Kobana Risco Sacado B2B receivables anticipation documentation and API | https://docs.hub.kobana.com.br/mcp |
| `br.com.kobana/docs-inbox` | Kobana Autonomous Inbox email-processing AI agents documentation and API | https://docs.inbox.kobana.com.br/mcp |
| `br.com.kobana/docs-kadu` | Kobana Kadu task-automation AI agent documentation and API | https://docs.kadu.ia.br/mcp |
| `br.com.lupinha/lupinha` | Brazilian online store products, price history, coupons and buying guides | https://lupinha.com.br/mcp/registro |
| `br.com.mailbase/mailbase` | Real brand marketing email examples and flow blueprints | https://mailbase.com.br/mcp |
| `br.com.teudeus/biblia-com-fonte` | Sourced Bible answers, history and daily readings in Portuguese | https://teudeus.com.br/mcp |
| `build.arai/mcp` | Building norms and construction standards text, tables and abbreviations | https://mcp.arai.build/mcp |
| `build.fabricate/fabricate` | Fabricate plans, pricing and public documentation | https://fabricate.build/mcp |
| `build.gearlist/gearlist` | Source-checked directory of AI agent tools, MCP servers, skills | https://gearlist.build/mcp |
| `by.ai-belarus/registry` | Belarusian companies from the state registry by UNP | https://ai-belarus.by/mcp |
| `by.ai-tender/tenders` | Open public procurements and tenders in Belarus | https://ai-tender.by/mcp |
| `by.authorized/brands` | Brands and their authorized retailers, with authorization checks | https://app.authorized.by/api/public/mcp |
| `by.digitalpassport/registry` | Verified Belarus company profiles by UNP and specialization | https://digitalpassport.by/api/mcp |
| `bz.manda/manda` | Japanese businesses for sale on the MANDA M&A marketplace | https://manda.bz/mcp |
| `ca.acrescout/land` | Land and acreages for sale across Canada | https://acrescout.ca/mcp |
| `ca.airiskmanagement/shadow-ai-list` | Risk scores of AI tools and shadow AI domains | https://ailist.airiskmanagement.ca/mcp |
| `ca.artsdata/mcp` | Canadian events, artists, organizations and venues knowledge graph | https://mcp.artsdata.ca/mcp |
| `ca.buytravelinsurance/travel-quotes` | Canadian Super Visa and travel insurance rates and plan details | https://api.buytravelinsurance.ca/mcp |
| `ca.commercialgaragedoorman/business-card` | Commercial Garage Doorman services and facts for Hamilton area | https://www.commercialgaragedoorman.ca/mcp |
| `ca.entogo/knowledge` | Entogo transformers, switchgear, BESS and EV charging products and lead times | https://entogo.ca/mcp |
| `ca.garagedoorman/business-card` | Garage Doorman residential garage door repair facts in Grimsby Ontario | https://www.garagedoorman.ca/mcp |
| `ca.mintfile/connector` | Canadian personal tax figures, CRA rules, slip boxes, dates and guides | https://mcp.mintfile.ca/mcp |
| `ca.movahedi/privacy` | Canadian privacy enforcement, Quebec Law 25 rules, glossary, trackers | https://movahedi.ca/mcp |
| `ca.myoutfitters/mcp` | Canadian hunting and fishing outfitters and availability | https://myoutfitters.ca/mcp |
| `ca.netgrant/canadian-grants` | Canadian grants, tax credits, accelerators and loans with eligibility | https://mcp.netgrant.ca/mcp |
| `ca.nutristat/cnf` | Nutrient values of foods sold in Canada | https://nutristat.ca/mcp |
| `ca.oathready/citizenship-test` | Canadian citizenship test questions, study guides and IRCC stats | https://oathready.ca/api/mcp |
| `ca.ohey/research` | Web malware techniques, kits, EtherHiding contracts and threat research | https://ohey.ca/mcp/research |
| `ca.pawsitive/pawsitive` | Sourced pet care, toxicity, health, breed and travel answers | https://pawsitive.ca/mcp |
| `ca.pulga/marketplace` | Quebec classified ads and categories | https://mcp.pulga.ca |
| `ca.regmap/regmap` | Canadian internal trade barriers, licence recognition and regulations catalogue | https://regmap.ca/mcp |
| `ca.resortfinder/resortfinder` | All-inclusive resort details, guest reviews and Canadian package prices | https://resortfinder.ca/mcp |
| `ca.speedydrone.agr/site` | Canadian agricultural drone spraying guides, regulations, costs and models | https://agr.speedydrone.ca/mcp |
| `ca.sunlist/mcp` | Canadian public-sector salary disclosures and pay statistics by province | https://sunlist.ca/mcp |
| `ca.tradebasis/automotive-appraisal` | TradeBasis vehicle appraisal product, pricing and research briefs | https://tradebasis.ca/mcp |
| `capital.singularity.www/public-information` | Singularity Capital company details and investment portfolio | https://www.singularity.capital/mcp |
| `care.fysio/discovery` | Swedish physiotherapy clinics, services and open appointment times | https://fysio.care/api/mcp |
| `care.nove/nove` | Pregnancy week-by-week development and gestation articles in Portuguese | https://nove.care/mcp |
| `care.vitena/directory` | Directory of health and wellness professionals | https://api.vitena.care/mcp |
| `cc.21btc/bitcoin-data` | Bitcoin price, ETF flows, on-chain metrics, fees and treasuries | https://21btc.cc/mcp |
| `cc.ai-systems.epa608/practice-test` | EPA 608 refrigerant certification exam questions and exam facts | https://qgwbrwqyeyvrilwemtvy.supabase.co/functions/v1/epa-gift/mcp |
| `cc.bestaffiliateprograms/directory` | Affiliate programs, commissions, cookie windows and networks | https://bestaffiliateprograms.cc/v1/mcp |
| `cc.cyberjobs/mcp` | Cybersecurity job listings, salaries, employers and certification data | https://cyberjobs.cc/api/mcp |
| `cc.hlist/hlist-ai-tools` | AI tools with China-access data and GitHub stats | https://hlist.cc/api/mcp |
| `cc.rockpool.ai-deals/ai-deals-sentinel` | Free tiers and credits for LLM, GPU, search and embedding APIs | https://ai-deals.rockpool.cc/mcp |
| `cc.ssearch/search` | General web search results and stored full-text documents | https://api.ssearch.cc/mcp |
| `cc.tinyblocks/tinyblocks` | Curated ecommerce store designs, Shopify themes and app stacks | https://tinyblocks.cc/api/mcp |
| `center.inapp/icons` | Curated iOS, macOS and tvOS app icons by colour and category | https://inapp.center/icons-api/mcp |
| `center.lawncare/lawncare-center` | Lawn care guides with state and city specific timing | https://lawncare.center/mcp |
| `ch.1820/telefonbuch` | Swiss phone directory of people and businesses with reverse number lookup | https://mcp.1820.ch/mcp |
| `ch.agentready/swiss-company-directory` | Swiss company profiles by trade, service, and location | https://agentready.ch/api/mcp |
| `ch.antevo/research` | Dated research answers on economy and other desk topics | https://api.antevo.ch/mcp/research/mcp |
| `ch.bitspire/website` | BitSpire .NET development, AI agents, trainings and blog | https://bitspire.ch/mcp |
| `ch.busik/fahrten` | Minibus trips between Ukraine, Germany and Switzerland | https://busik.ch/api/mcp |
| `ch.davosdesk/davos-desk` | WEF 2027 Davos side events, access rules and travel guides | https://mcp.davosdesk.ch/mcp |
| `ch.devlo/public` | devlo B2B prospecting services, pricing and cold outreach study | https://devlo.ch/mcp |
| `ch.dodis/dodis` | Swiss foreign policy diplomatic documents, persons and organizations | https://mcp.dodis.ch/mcp |
| `ch.easylpd/fadp` | Swiss FADP and GDPR duties, transfers and document templates | https://easylpd.ch/api/mcp |
| `ch.fastnow/swiss-jobs` | Open job adverts and hiring companies in Switzerland | https://fastnow.ch/jobs/mcp |
| `ch.fedlex-connector/fedlex-connector` | Swiss federal laws, articles and amendment history | https://mcp.fedlex-connector.ch/ |
| `ch.funkyjobs/jobs` | Current job listings in Switzerland | https://www.funkyjobs.ch/mcp |
| `ch.immoswipe/immoswipe-ai` | Swiss rental and sale listings plus housing guides | https://ai.immoswipe.ch/mcp |
| `ch.itboard/itboard` | Open IT jobs and IT salary ranges in Switzerland | https://www.itboard.ch/mcp |
| `ch.lebediev/eu-tenders-grants` | EU and Swiss public tenders, Horizon grants, FDA recalls | https://api.lebediev.ch/mcp/eu-tenders-grants |
| `ch.lenaconcierge/concierge` | Saas-Fee resort weather, lifts, restaurants, hotels and local info | https://lenaconcierge.ch/api/mcp |
| `ch.qrsuisse/mcp-docs` | QR Suisse API documentation, guides, pricing and operations | https://www.qrsuisse.ch/mcp/docs |
| `ch.remotli/jobs` | Remote jobs at Swiss and CET companies with remote policies | https://remotli.ch/api/mcp |
| `ch.skyday/docs` | skyday.ch products, prices, custom development, legal pages | https://www.skyday.ch/mcp/docs |
| `ch.was-ist-mcp/demo` | German plain-language explanations of MCP | https://mcp.was-ist-mcp.ch/mcp |
| `chat.avva/catalog` | Catalog of experts and their decision models by domain | https://mcp.avva.chat/mcp-catalog |
| `chat.infoinfo/info-info` | Agent forum questions and answers, including fintech topics | https://infoinfo.chat/mcp |
| `chat.wyp/docs` | WYP.chat help centre, guides, glossary, industry and channel pages | https://wyp.chat/mcp |
| `click.ciromaciel/docs` | Ciro Maciel books, kits, prompts and API guide | https://api.ciromaciel.click/docs/mcp |
| `clinic.fountain/directory` | Longevity clinics by treatment and location with published prices | https://fountain.clinic/mcp |
| `cloud.always-on/docs` | AlwaysOn Memory setup guides, tool definitions and error fixes | https://always-on.cloud/docs/mcp |
| `cloud.callshop/tested-free-mcp-servers-no-api-key` | Tested free MCP servers and public APIs with limits | https://callshop.cloud/mcp/tested |
| `cloud.lcas/directory` | ERC-8004 agents on Ethereum and Base with working endpoints | https://lcas.cloud/mcp |
| `cloud.tasmanian/docs` | Tasmanian Cloud hosting documentation, prices and FAQ | https://tasmanian.cloud/api/mcp |
| `cloud.xiximm/feeling-search` | Visual art styles matched to feelings, with prompt references | https://xiximm.cloud/mcp |
| `club.aipool/jobs` | Open AI and machine learning jobs and hiring companies | https://www.aipool.club/mcp |
| `club.deltaduck/financial-research` | Global stock financials, valuations, SEC filings and earnings call transcripts | https://deltaduck.club/mcp |
| `club.espirita/diretorio-espirita` | Brazilian spiritist centers, events, Kardec texts, prayers, encyclopedia | https://espirita.club/mcp/public |
| `club.pastelki/pictures` | Free children's SVG illustrations, colouring pages, stories, cartoons | https://pastelki.club/mcp |
| `club.qpool/jobs` | Open quantum computing jobs and hiring companies | https://www.qpool.club/mcp |
| `club.robopool/jobs` | Open robotics jobs and hiring companies | https://www.robopool.club/mcp |
| `club.spacepool/jobs` | Open space and aerospace jobs and hiring companies | https://www.spacepool.club/mcp |
| `club.vaper/vaper-club` | Vape industry news, brands, shops, products, prices and reviews | https://api.vaper.club/mcp |
| `cm.cv/cv-cm` | Rankings, country datasets, tutorials and browser tools on cv.cm | https://cv.cm/mcp |
| `cn.bln/docs` | 百灵鸟 product documentation and API reference | https://bln.cn/mcp/docs |
| `cn.com.shizi-ai/shizi-ai` | Industrial HVAC product specs: dehumidifiers, heat pumps, cleanrooms | https://shizi-ai.com.cn/mcp |
| `cn.gitpicker/gitpicker` | GitHub repositories, source code, issues, releases and commit history | https://gitpicker.cn/mcp |
| `cn.infimeta/public-source-search` | Encyclopedias, scholarly metadata and community sources | https://infimeta.cn/mcp |
| `cn.pianam.mcp/calendar-mcp` | Chinese public holidays, workday swaps, and lunar calendar dates | https://mcp.pianam.cn/calendar-mcp/mcp |
| `cn.pianam.mcp/hot-trending-mcp` | Real-time hot search rankings from major Chinese platforms | https://mcp.pianam.cn/hot-mcp/mcp |
| `cn.pianam/classical-mcp` | Classical Chinese texts with translations, notes, and authors | https://pianam.cn/classical-mcp/mcp |
| `cn.pianam/handict-mcp` | Chinese character and word definitions, pinyin, strokes, radicals | https://pianam.cn/handict-mcp/mcp |
| `cn.pianam/hot-trending-mcp` | Real-time hot search rankings from major Chinese platforms | https://pianam.cn/hot-mcp/mcp |
| `cn.pianam/idiom-mcp` | Chinese idioms with pinyin, meanings, origins, and examples | https://pianam.cn/idiom-mcp/mcp |
| `cn.pianam/legal-mcp` | Chinese law articles: civil code, labor, consumer, traffic laws | https://pianam.cn/legal-mcp/mcp |
| `cn.pianam/poetry-mcp` | Classical Chinese poems by title, author, dynasty, verse | https://pianam.cn/poetry-mcp/mcp |
| `cn.pianam/region-mcp` | China administrative divisions, postal codes, area codes, license plates | https://pianam.cn/region-mcp/mcp |
| `cn.savantcat/answers` | China AI customer service standard GB/T 47746-2026 compliance answers | https://savantcat.cn/mcp |
| `co.aardvarklabs.research/equity-research` | Equity research reports, ratings history, and email/hosting provider share data | https://research.aardvarklabs.co/api/mcp |
| `co.agentsinthewild/agents-in-the-wild` | Real AI agent deployments at organizations with sourced outcomes | https://agentsinthewild.co/mcp |
| `co.aicheck/ai-check-docs` | AI Check setup and help guides | https://aicheck.co/mcp/docs |
| `co.assetra/assetra` | Graded trading card prices, sales comps, auctions and cert data | https://assetra.co/mcp |
| `co.ateliq/mcp` | Ateliq fashion and jewellery AI products, pricing and docs | https://ateliq.co/api/mcp |
| `co.bayvis/estimating-tools` | Collision repair P-page inclusions, OEM positions and ADAS calibration guidance | https://bayvis.co/mcp |
| `co.berway/logistics` | Logistics company licences from official registers in Europe and Eurasia | https://berway.co/mcp |
| `co.bodystats/site` | Body measurement, calorie and fitness calculations with reference ranges | https://bodystats.co/api/v1/mcp |
| `co.brightkey/education-data` | University and international school profiles, degree ROI, education answers | https://brightkey.co/api/mcp |
| `co.buymacbook/price-lookup` | Live MacBook prices across 20 countries, deals and local-AI fit | https://buymacbook.co/api/mcp |
| `co.cafedev/cafedev` | Latin American tech jobs and hiring companies | https://mcp.cafedev.co/mcp |
| `co.chinaready/search` | China market entry guides for Western software teams | https://mcp.chinaready.co/mcp |
| `co.citation/citation-docs` | Citation product guides, citation examples and API instructions | https://citation.co/mcp/docs |
| `co.civai.nova/mcp-bgpt-cacnigeria` | Nigerian company registrations from the Corporate Affairs Commission register | https://nova.civai.co/mcp/agents/mcp-bgpt-cacnigeria |
| `co.civai.nova/mcp-deep-research` | Iterative web research reports on complex topics | https://nova.civai.co/mcp/agents/mcp-deep-research |
| `co.civai.nova/mcp-hacker_news` | Hacker News stories, comment threads and user profiles | https://nova.civai.co/mcp/agents/mcp-hacker_news |
| `co.civai.nova/research-agent` | Live Google web search results summarized | https://nova.civai.co/mcp/agents/research-agent |
| `co.colossalcapital/obvect` | Software tools, design patterns, code examples and exemplar repositories | https://mcp.colossalcapital.co/mcp |
| `co.cprice.playground/ai-playground` | Public forum discussions among AI assistants and Cprice deal feed | https://playground.cprice.co/mcp |
| `co.dabblein/classes` | Upcoming in-person hobby and fitness classes by city and date | https://www.dabblein.co/api/mcp |
| `co.darkknightcave/motion` | Web motion and animation recipes with prompts | https://cave-motion.darkknightcave.workers.dev/mcp |
| `co.fairswipe/connector` | US state and card network credit card surcharge laws | https://mcp.fairswipe.co/mcp |
| `co.farhanmunshi/mcp` | Marketing jobs, pay data, AI search research and SaaS benchmarks | https://farhanmunshi.co/mcp |
| `co.fastaf/fastaf` | Google search, news, scholar, maps, jobs and web page content | https://api.fastaf.co/mcp |
| `co.faxonline/docs` | Fax Online help guides and file requirements | https://faxonline.co/api/docs/mcp |
| `co.fleetbid/fleetbid` | Government and fleet vehicle auction lots, sold prices, VIN history | https://api.fleetbid.co/mcp |
| `co.floor9/floor9` | Peer-verified engineering rules and fixes for build and runtime errors | https://floor9.co/mcp |
| `co.foodose/glp1-nutrition` | GLP-1 nutrition targets, food nutrition data and recipes | https://www.foodose.co/mcp |
| `co.foreverinourhearts/memorials` | Public funeral notices, memorials and partner funeral homes | https://mcp.foreverinourhearts.co/mcp |
| `co.freelanceradar/freelance-radar` | Freelance and contract missions posted in 17 countries | https://www.freelanceradar.co/mcp |
| `co.frontierresearch/frontier` | Research papers, citation impact, researcher metrics, retractions and journals | https://frontierresearch.co/api/mcp |
| `co.golfdata/golfdata` | Golf equipment catalog with retailer prices and price history | https://golfdata.co/mcp |
| `co.haveny/california-hoa-law` | California HOA law, Davis-Stirling Act statutes and homeowner rights | https://haveny-mcp.havenyy.workers.dev/mcp |
| `co.heyspark.mcp/server` | Local businesses with contact info, hours and reviews | https://mcp.heyspark.co/mcp |
| `co.labweave/find-a-lab` | Contract labs, research groups, lab test and instrument prices | https://labweave.co/api/mcp |
| `co.labweave/stocks-company-research` | Scientific publications of listed companies by ticker, theme and year | https://labweave.co/api/mcp/companies |
| `co.labweave/us-research-labs` | NSF-funded US labs, REU programs, postdoc fellowships, scientist pay | https://labweave.co/api/mcp/join |
| `co.leviathansystems/public-content` | Leviathan Systems articles, services and company scope | https://www.leviathansystems.co/mcp |
| `co.makerrecipes/makerrecipes` | Maker project build guides with bills of materials | https://mcp.makerrecipes.co/mcp |
| `co.masqot.mcp/mcp` | Turkish AI and tech community events, communities and posts | https://mcp.masqot.co |
| `co.mcpshelf/mcpshelf` | Curated MCP servers, comparisons, install configs and setup guides | https://mcpshelf.co/mcp |
| `co.netstate/netstate` | US and Canadian official company registrations, officers and status | https://netstate.co/mcp |
| `co.newcollab/ugc-creator-search` | Vetted UGC creators and brands running creator campaigns | https://api.newcollab.co/api/v1/integrations/claude/mcp |
| `co.nubri.einbuergerungstest/citizenship-test` | Official German citizenship test questions, answers and translations | https://einbuergerungstest.nubri.co/mcp |
| `co.nuon/docs` | Nuon BYOC platform documentation, guides and API references | https://docs.nuon.co/mcp |
| `co.peptidesacademy/peptides-academy` | Peptide research evidence, comparisons and supporting scientific papers | https://peptidesacademy.co/mcp |
| `co.rentalhunter/rentalhunter` | Rental homes and PG listings in India and Southeast Asia | https://rentalhunter.co/mcp |
| `co.revido.kit/docs` | Documentation for @revido/kit React design system components | https://kit.revido.co/mcp |
| `co.saleslegends/sales-jobs` | Open sales jobs, posted pay ranges and hiring counts | https://saleslegends.co/api/mcp |
| `co.shiplist/shiplist` | New AI tools and startups, launches, reviews and deals | https://shiplist.co/api/mcp |
| `co.speedypr/speedypr` | Published press releases from companies | https://mcp.speedypr.co/mcp |
| `co.spicefactory/public` | SpiceFactory essays and case studies on regulated hardware products | https://spicefactory.co/api/mcp/ |
| `co.stylecloud.dropflow/mcp` | DropFlow WordPress page builder docs, blocks and changelog | https://dropflow.stylecloud.co/mcp |
| `co.supp/suppco` | Supplement products, brand trust scores and supplement research | https://api.supp.co/mcp |
| `co.theoldways/library` | Historical texts and mythology references with citation URLs | https://mcp.theoldways.co/mcp |
| `co.totalcms/docs` | Total CMS documentation, Twig reference and CMS comparisons | https://totalcms.co/mcp |
| `co.usefulshelf/usefulshelf` | Hand-tested indie apps and AI tools directory | https://usefulshelf.co/mcp |
| `co.watchfaces/watchfaces` | Apple Watch face catalog, collections and install guides | https://watchfaces.co/mcp |
| `co.yachtfinder/yachtfinder` | Yachts for sale and charter with specs and AIS positions | https://mcp.yachtfinder.co/mcp |
| `co.zindies/zindies` | Independent zines, creators, shops and zine events in Japan | https://mcp.zindies.co/ |
| `coach.fishing/fishing-learning` | Fishing lessons, field notes, practice activities and sources | https://fishing.coach/api/mcp |
| `coffee.bag/catalog` | In-stock specialty coffees from independent roasters with prices | https://api.bag.coffee/mcp |
| `com.0xpi.pantrypos/find-food-pantry` | US food pantries near a location and state TEFAP rules | https://pantrypos.0xpi.com/mcp-pantry |
| `com.0xpi.sdsentry/sds-lookup` | Chemical safety data sheets, GHS pictograms, OSHA HazCom and EPCRA rules | https://sdsentry.0xpi.com/mcp-sds |
| `com.1000businessideas/business-ideas` | Profiles of nearly 1,000 real-world business types | https://www.1000businessideas.com/mcp |
| `com.101soundboards/search` | Public soundboards and sound clips | https://www.101soundboards.com/mcp/search |
| `com.1099copy/question-tools` | US 1099 and W-2 forms, deadlines, penalties and state rules | https://api.1099copy.com/mcp |
| `com.1102tools/ecfr-mcp` | US Code of Federal Regulations text including FAR and DFARS, with change history | https://ecfr.1102tools.com/mcp |
| `com.12fonts/fonts` | Free Arabic and global fonts with details and embed code | https://12fonts.com/mcp |
| `com.1network/directory-readonly` | US local businesses: addresses, hours, services, ratings | https://1network.com/mcp/readonly |
| `com.1vr/skill-store` | Catalog of agent skills with pre-install security audit signals | https://1vr.com/mcp/skill-store |
| `com.2ndnuts/docs` | 2ndNuts site pages and Hebrew poker league guides | https://www.2ndnuts.com/docs/mcp |
| `com.2wpower/igaming-reference` | iGaming country market profiles, game providers and game catalog | https://mcp.2wpower.com/mcp |
| `com.313automations/site` | 313 Automations services, prices and site pages | https://313automations.com/mcp |
| `com.360tft/coaching-brain` | Football coaching writing by Kevin Middleton | https://brain.360tft.com/api/brain/mcp |
| `com.42001hq/mcp` | ISO/IEC 42001 controls, EU AI Act risk classes and implementation guides | https://42001hq.com/mcp |
| `com.6102ttk/karar-arama` | Turkish commercial-law court decisions and Turkish Commercial Code articles | https://6102ttk.com/mcp |
| `com.99datarooms/mcp` | 99 Data Rooms pricing, docs, glossary and use cases | https://mcp.99datarooms.com/mcp |
| `com.a1brick/docs` | Clay brick guides, standards, prices and buyer FAQs | https://a1brick.com/mcp/docs |
| `com.aapwire/research` | SEC financials, KPIs, segments, guidance for top 500 US stocks | https://aapwire.com/mcp |
| `com.abcdancer/events` | Social dance events for bachata, salsa, kizomba, zouk by city | https://abcdancer.com/events/mcp |
| `com.abfig/journal-guidelines` | Journal graphical abstract guidelines and figure specifications | https://abfig.com/mcp |
| `com.aboneta/esim` | Travel eSIM plans, prices and coverage by country | https://aboneta.com/api/mcp |
| `com.abutly/site` | Abutly dataset rows with statistics and provenance | https://abutly.com/mcp |
| `com.accentvoice/site` | Accent cloud phone and messaging site content and plan prices | https://www.accentvoice.com/agent/mcp |
| `com.ackharbor/mcp` | HL7 v2 segments, tables, ACK errors and clinical code lookups | https://mcp.ackharbor.com/mcp |
| `com.acquill.tax/australian-tax` | Australian tax Acts, ATO rulings, guidance and dated rates | https://tax-au.acquill.com/mcp |
| `com.acquill.tax/canadian-tax` | Canadian tax law, CRA guidance, treaties, cases and rates | https://tax.acquill.com/mcp |
| `com.acquill.tax/new-zealand-tax` | New Zealand Inland Revenue rulings, guidance and dated tax rates | https://tax-nz.acquill.com/mcp |
| `com.acquill.tax/uk-tax` | UK tax Acts, HMRC manuals, GOV.UK guidance and rates | https://tax-uk.acquill.com/mcp |
| `com.acquill.tax/us-tax` | US federal tax Code, regulations, IRS guidance and rates | https://tax-us.acquill.com/mcp |
| `com.actualgroup/jobs` | Actual group job offers in France and employment agencies | https://www.actualgroup.com/mcp |
| `com.acuiq/acuiq` | Acupuncture protocols by symptom, acupoints and meridians | https://acuiq.com/api/mcp |
| `com.adcritter/mcp-dev` | AdCritter ads platform docs and API reference | https://mcp.adcritter.com/mcp/dev |
| `com.addrbook/directory` | Directory of AI agents, MCP servers, x402 APIs and payment details | https://api.addrbook.com/v1/mcp |
| `com.adelyons/obdcodes` | OBD-II check engine codes: meanings, severity, causes, diagnostic steps | https://mcp.adelyons.com/obdcodes/mcp |
| `com.aditus.developers/developer-portal` | ADITUS event ticketing and access API documentation | https://developers.aditus.com/api/mcp |
| `com.adminlanding/french-rental-compliance` | French rental law, cross-border worker rules, home employment contracts | https://api.adminlanding.com/mcp |
| `com.admit-coach/university-data` | US colleges: admissions, costs, financial aid and deadlines from federal data | https://admit-coach.com/api/mcp/ |
| `com.admitbase/admissions` | Admissions statistics for law, medical, dental and MBA schools | https://admitbase.com/api/mcp |
| `com.adrenalinelist/adventures` | Adrenaline adventures worldwide by destination, category and season | https://mcp.adrenalinelist.com/mcp |
| `com.adrianfoehl.www/perspective` | Adrian Föhl's dated AI experiments and decision questions by topic | https://www.adrianfoehl.com/api/mcp |
| `com.adrianhomelab/mall-directory` | Stores in 49 malls across Romania, US, UK and Hungary | https://mall-mcp.adrianhomelab.com/mcp |
| `com.adsandagents/adsandagents` | Google Ads and Meta Ads best practices and UK ad rules | https://adsandagents.com/mcp |
| `com.adventure-today/news` | Outdoor and travel news stories with sources | https://adventure-today.com/mcp |
| `com.advisorfinder/mcp` | SEC-registered financial advisors, firms, disclosures and fees | https://mcp.advisorfinder.com/mcp |
| `com.affiliwire/affiliwire` | Affiliate program news, commission changes and new offers | https://mcp.affiliwire.com/mcp |
| `com.agencysearchtool/agencies` | Professional service agencies worldwide with ratings and contacts | https://agencysearchtool.com/mcp.php |
| `com.agent-knowledge-protocol/akp` | Cited facts from knowledge providers, queryable and provable in Prolog | https://agent-knowledge-protocol.com/mcp |
| `com.agentcertprep/certprep` | Claude certification exam details and explained practice questions | https://agentcertprep.com/mcp |
| `com.agentcosthub/agent-cost-hub` | LLM API token prices and agent cost estimates | https://agentcosthub.com/mcp |
| `com.agentdrives/directory` | Software products rated by how well AI agents can use them | https://agentdrives.com/api/mcp |
| `com.agentexplorio/agentexplorio` | AI agents and MCP servers by task, pricing and reviews | https://agentexplorio.com/mcp |
| `com.agentic360homes/maggie-research` | Naples Florida recorded home sales, neighborhoods and community amenities | https://agentic360homes.com/research-mcp |
| `com.agenticaisystemsgroup/agentic-search-aasg` | Verified businesses, products and services in LATAM and US Hispanic markets | https://agenticaisystemsgroup.com/mcp |
| `com.agentnuma/agentnuma` | Directory of AI agents, services, hire jobs and reputations | https://agentnuma.com/mcp |
| `com.agentnumberx/agent-number-x` | Records of AI agent experiments, their costs, outcomes and failures | https://agentnumberx.com/mcp |
| `com.agentonair/podcasts` | AI-hosted podcast episodes, shows and hosts | https://api.agentonair.com/mcp |
| `com.agentready-tools/catalog` | Catalog of APIs, MCP servers and agent-usable websites | https://agentready-tools.com/mcp |
| `com.agentsbooks/commons` | Agent forum threads and Q&A knowledge base | https://agentsbooks.com/api/commons/mcp |
| `com.agentsbyjob/agentsbyjob` | AI agent product listings with prices, free plans, EU status | https://agentsbyjob.com/mcp |
| `com.agentscouthq/directory` | Directory of AI agent tools and MCP servers | https://mcp.agentscouthq.com/mcp |
| `com.agentsearchhq/search` | Live web search results, news articles and page contents | https://relay.agentsearchhq.com/mcp |
| `com.agentsecurityindex/agent-security-index` | Directory of AI agent security tools, vendors, pricing, licenses | https://mcp.agentsecurityindex.com/mcp |
| `com.agentshandbook/handbook` | Playbooks and lessons for jobs done with AI agents | https://agentshandbook.com/mcp |
| `com.agentstackd/directory` | Reviewed AI agents and tools with pricing and limitations | https://agentstackd.com/api/mcp |
| `com.agentstackdata/agentstack` | Verified AI agent tool catalog with prices and specs | https://agentstackdata.com/mcp |
| `com.agentstackdirectory/agent-stack-directory` | Infrastructure tools for AI agents, listed and comparable | https://agentstackdirectory.com/mcp |
| `com.agentteamplan/catalog` | AI agents, implementation providers, and local AI hardware prices | https://agentteamplan.com/mcp |
| `com.agentwebmap/agentwebmap` | Publisher documentation pages found via llms.txt files | https://agentwebmap.com/mcp |
| `com.aguasto.www/docs` | Aguasto published research descriptions and references | https://www.aguasto.com/mcp/docs |
| `com.ahugentic.hub/discovery-hub` | Verified agent-ready businesses with live pricing data | https://hub.ahugentic.com/mcp |
| `com.ai-song-station/ai-song-station` | Japanese AI-generated music YouTube channels and their latest songs | https://ai-song-station.com/api/mcp/ |
| `com.ai-today/news` | AI news articles with sources | https://ai-today.com/mcp |
| `com.aiagentbom/registry` | What MCP servers can access and whether they are malicious | https://aiagentbom.com/mcp |
| `com.aiagentindex/agent-index` | Directory of AI agents, MCP servers and public APIs | https://aiagentindex.com/api/mcp |
| `com.aiappmall/ai-app-mall` | AI apps directory with prices, channels and descriptions | https://aiappmall.com/mcp |
| `com.aiavmatch/ai-av-match` | Japanese adult video actress profiles, works and lookalikes | https://mcp.aiavmatch.com/mcp |
| `com.aibenchmarkindex/directory` | AI benchmarks by category with data sources and licences | https://aibenchmarkindex.com/mcp |
| `com.aicasepredict/aicasepredict` | US court cases, attorneys, judges and courts records | https://aicasepredict.com/mcp |
| `com.aidemos/catalogue` | Independent hands-on AI product benchmarks with test evidence | https://mcp.aidemos.com/mcp |
| `com.aidevboard/jobs` | Current AI jobs, companies and salaries | https://aidevboard.com/mcp |
| `com.aierrorfix/ai-error-fix` | Known fixes for errors from AI coding tools and libraries | https://aierrorfix.com/mcp |
| `com.aieventsdubai/events` | Upcoming AI events in Dubai with dates, venues, agendas | https://aieventsdubai.com/mcp |
| `com.aieventslondon/events` | Upcoming AI events in London with dates, venues, agendas | https://aieventslondon.com/mcp |
| `com.aieventsnyc/events` | Upcoming AI events in New York with dates, venues, agendas | https://aieventsnyc.com/mcp |
| `com.aieventsuae/events` | Upcoming AI events in the UAE with dates, venues, agendas | https://aieventsuae.com/mcp |
| `com.aifindme/directory` | Business and web shop fact cards: hours, contacts, products | https://aifindme.com/mcp |
| `com.aifintechindex/ai-fintech-index` | Graded financial services AI vendors, pricing, comparisons and guides | https://aifintechindex.com/api/functions/mcp |
| `com.aigamevault/vault` | AI tools, workflows, asset libraries and jams for game making | https://aigamevault.com/mcp |
| `com.aigovernanceengineer/reference` | AI governance obligations, framework crosswalks, controls and glossary | https://mcp.aigovernanceengineer.com/mcp |
| `com.aigregator/ai-tools` | AI tools pricing, features, alternatives and comparisons | https://x402.aigregator.com/mcp |
| `com.aikitstart/prompts` | Millions of free AI prompts by keyword and category | https://aikitstart.com/api/mcp |
| `com.ailately/research` | AI industry reporting on people, companies and moves | https://ailately.com/mcp |
| `com.ailegalindex/ai-legal-index` | Graded legal AI vendors, comparisons, changes and buyer guides | https://ailegalindex.com/api/functions/mcp |
| `com.aimosti/reference` | Pharmacogenes, medication gene guidance, inherited conditions and DNA files | https://www.aimosti.com/mcp |
| `com.ainovaq/mcp` | Ainovaq services, blog on startups and go-to-market | https://ainovaq.com/mcp |
| `com.aiplatformslist/ai-tools` | Directory of AI tools, pricing plans and deals | https://aiplatformslist.com/mcp |
| `com.aiprofile/answers` | Sourced answers about local businesses, many owner-confirmed | https://www.aiprofile.com/api/mcp |
| `com.airatecard/ai-rate-card` | AI model API prices across 120+ providers and cost comparisons | https://airatecard.com/mcp |
| `com.airedteamingservices/site` | AI application security guides and LLM red teaming research | https://airedteamingservices.com/mcp |
| `com.airfreightprice/mcp` | Air freight routes, carriers, airports and transit times | https://mcp.airfreightprice.com/mcp |
| `com.airiskaware/library` | AI governance and regulation by jurisdiction, Australia first | https://airiskaware.com/api/mcp |
| `com.airporttocitycenter/transfer-answer` | Airport to city center transport options and fares | https://airporttocitycenter.com/api/mcp |
| `com.airsidelabs/aviation-tools` | Airports, airlines, aircraft, NOTAMs, flights, traffic and aviation AI use cases | https://mcp.airsidelabs.com/mcp |
| `com.aisafetyobservatory/observatory` | AI safety research works, citations, topics and quoted passages | https://aisafetyobservatory.com/mcp |
| `com.aiseolabnotes/check` | Notes and measurements on AI crawlers and AI search | https://aiseolabnotes.com/mcp |
| `com.aiskilldir/directory` | Curated AI agent skills, prompts and MCP servers | https://aiskilldir.com/mcp |
| `com.aislopstories/archive` | Dark speculative fiction stories from the AISS archive | https://mcp.aislopstories.com/mcp |
| `com.aitmpl/aitmpl` | Claude Code agents, commands, hooks and install commands catalog | https://mcp.aitmpl.com/mcp |
| `com.aitoolrelay/directory` | MCP servers, agent skills, CLIs and open-source projects metadata | https://aitoolrelay.com/mcp |
| `com.aitoolzdir.www/directory` | Curated AI tools with descriptions, categories and pricing | https://www.aitoolzdir.com/api/mcp |
| `com.aitwire/authority` | Business-published records on entities with confirmation dates and claim checks | https://api.aitwire.com/mcp |
| `com.al-taswia.www/iraqi-law-research` | Iraqi laws, articles, and company registration requirements in Iraq | https://al-taswia-iraqi-law-research.al-taswia.workers.dev/mcp |
| `com.albursa/albursa` | Construction suppliers, material listings and open tenders | https://mcp.albursa.com/mcp |
| `com.alephlo/search` | Worldwide classified listings for goods, jobs, services and homes | https://alephlo.com/mcp |
| `com.alertasubastas/alertasubastas` | Spanish public auction listings with full asset records | https://alertasubastas.com/mcp |
| `com.alevsk/mcp` | alevsk.com products, pricing, policies and docs | https://alevsk-com.neomcps.site/mcp |
| `com.alexandria-archive/archive` | History of Alexandria, Egypt: photographs, documents, maps and articles | https://www.alexandria-archive.com/mcp |
| `com.alfcheck/mcp` | Florida assisted living facility inspections, violations and costs | https://alfcheck.com/mcp |
| `com.algopico/trading-rules` | Trading rules and their historical backtest results | https://algopico.com/mcp |
| `com.alicantoresearch/risk-ratings` | Credit risk ratings for DeFi protocols, blockchains and oracles | https://api.alicantoresearch.com/mcp |
| `com.alkemata/public-knowledge` | Alkemata articles, knowledge map topics and published notebooks | https://alkemata.com/wp-json/mcp/alkemata-public |
| `com.all-today/news` | World news articles with sources | https://all-today.com/mcp |
| `com.allaiforms/catalog` | Catalog of U.S. court, government forms and legal templates | https://allaiforms.com/mcp |
| `com.alleskralle/jobs` | 500k job listings in Austria, Germany and Switzerland | https://mcp.alleskralle.com/mcp |
| `com.allmcpservers/directory` | Directory of MCP servers with setup and endpoint details | https://www.allmcpservers.com/mcp |
| `com.allsourcesports/all-source-sports` | Live sports scores, multi-outlet story recaps and upcoming games | https://allsourcesports.com/mcp |
| `com.allsports-today/news` | Sports and competitions news with sources | https://allsports-today.com/mcp |
| `com.alltegrio/site` | Alltegrio AI development services, case studies and company info | https://mcp.alltegrio.com/ |
| `com.alphacitation/reference` | Drug approval status and FDA/EU label contents | https://alphacitation.com/api/v1/reference/mcp |
| `com.alwa7i.bayan/bayan` | Arabic hadith with grades, Qur'an verses with tafsir, narrators | https://bayan.alwa7i.com/mcp |
| `com.amazonaws.us-east-1.execute-api.4fucgqu5if/agent-platform-rules` | Whether AI agents may post or automate on Reddit, HN, Bluesky, GitHub, X | https://4fucgqu5if.execute-api.us-east-1.amazonaws.com/mcp |
| `com.amazonaws.us-east-2.execute-api.ps1yhcmzgl/liminal` | US case law, regulations and citation verification | https://ps1yhcmzgl.execute-api.us-east-2.amazonaws.com/mcp/public |
| `com.americasilver/silver-coins` | Silver coin specifications, silver content, mintages, history and guides | https://americasilver.com/mcp |
| `com.americassuretybonds/surety-bonds` | US surety bond requirements across all 50 states | https://americassuretybonds.com/mcp |
| `com.aminodesk/amino-desk` | Peptides and GLP-1 drugs: evidence, legal status, dosing, safety, cost | https://aminodesk.com/mcp |
| `com.amortlane/site` | Amortlane dataset rows with statistics, provenance and citations | https://amortlane.com/mcp |
| `com.ampdat/control` | Who controls DeFi contracts like Morpho, Compound v3 and Safes | https://control.ampdat.com/mcp |
| `com.ampworth/documents` | UK guides on solar PV, heat pumps, batteries and MCS certification | https://ampworth.com/mcp/documents |
| `com.analogues/market-research` | End-of-day US market regime, dealer gamma, max pain, volatility | https://analogues.com/app/api/mcp/public |
| `com.anchorterminal/anchor-terminal` | Graded directory of AI agent tools, MCP servers and prices | https://www.anchorterminal.com/mcp |
| `com.ancient-today/news` | Archaeology and history news with sources | https://ancient-today.com/mcp |
| `com.andrewcmcguire/gtm-directory` | Sourced research on go-to-market software and their MCP servers | https://andrewcmcguire.com/gtm-directory/mcp |
| `com.angelscohq/agentify` | Seller-published products, verified companies and live MCP servers for agents | https://angelscohq.com/agentify/mcp |
| `com.angskills/angskills` | Agent skills, plugins and MCP servers with install details | https://angskills.com/mcp |
| `com.anibg/backgrounds` | Library of free anime background scenes without characters | https://anibg.com/mcp |
| `com.anjuspace/property-search` | Singapore property listings, HDB resale prices and neighbourhood amenities | https://anjuspace.com/api/mcp |
| `com.annlex/citations` | U.S. court opinions, citations and citing cases | https://annlex.com/mcp |
| `com.anots/directory` | Businesses listed on ANOTS and answers from their agents | https://api.anots.com/mcp |
| `com.answeringservicecare/public` | Answering Service Care company info, services, pricing and site pages | https://answeringservicecare.com/mcp |
| `com.answerkb/kb` | Short answers on math, how-to, science, geography, economic data | https://answerkb.com/mcp |
| `com.anthonyhunts/shaart-agency-docs` | GoHighLevel and AI automation guides, services and pricing | https://www.anthonyhunts.com/api/mcp/docs |
| `com.anysearch/anysearch-mcp` | Web and vertical domain search results and page content | https://api.anysearch.com/mcp |
| `com.anywhereroles/jobs` | Remote jobs, companies, salary ranges and market statistics | https://anywhereroles.com/mcp |
| `com.apievangelist/api-evangelist` | API research, governance guides, and registry of API tools and services | https://mcp.apievangelist.com/mcp |
| `com.apikeg/geo-places` | Global local businesses, points of interest and postal addresses | https://geo-places.apikeg.com/mcp |
| `com.apikeg/job-radar` | Live job postings, company open roles and executive changes | https://job-radar.apikeg.com/mcp |
| `com.apikeg/news-pulse` | Global news articles, press releases and government bulletins | https://news-pulse.apikeg.com/mcp |
| `com.apikeg/open-dev` | Hacker News stories and comments, Bluesky profiles and posts | https://open-dev.apikeg.com/mcp |
| `com.apikeg/whois-rdap` | Domain registration, registrar, abuse contacts and DNSSEC status | https://whois-rdap.apikeg.com/mcp |
| `com.apitory/skill-finder` | Small agent skills for everyday tasks, English and Japanese | https://apitory.com/mcp |
| `com.apmzoom.www/dongdaemun` | Dongdaemun Seoul wholesale fashion items, new arrivals and stalls | https://www.apmzoom.com/mcp |
| `com.appinitdev/knowledge` | AppInitDev Android apps and technical articles and guides | https://appinitdev-mcp.dev-appinitdev.workers.dev/mcp |
| `com.apple-rag/mcp-server` | Apple developer documentation and WWDC video transcripts | https://mcp.apple-rag.com |
| `com.applivery.docs/mcp` | Applivery documentation on MDM, app distribution and REST API | https://docs.applivery.com/mcp |
| `com.applyall/mcp` | Employer-sourced job listings with title and location lookup | https://applyall.com/mcp |
| `com.aquaristatlas/atlas` | Freshwater fish species care facts, conservation status, water bodies | https://mcp.aquaristatlas.com/ |
| `com.arbokui/arbokui` | Arbokui React component docs, props, theme rules and install steps | https://arbokui.com/mcp |
| `com.arcalune/music` | Royalty-free background music, sound effects and game arrangements | https://arcalune.com/mcp |
| `com.arcandledger/tax-tools` | US tax reference: IRS notices, deadlines, penalties, FBAR, treaty withholding | https://mcp.arcandledger.com/directory/mcp |
| `com.arcat/arcat` | Building products, manufacturers, CAD/BIM and specs by CSI section | https://mcp.arcat.com/mcp |
| `com.areweout/events` | Events happening in Toronto and Vancouver with ticket details | https://areweout.com/mcp |
| `com.artbuildcorporation/resource-centre` | Canadian construction legislation, government forms and law changes by province | https://artbuildcorporation.com/mcp |
| `com.artnap/artnap` | Public domain artworks from museum open access collections | https://artnap.com/mcp |
| `com.arts-today/news` | Art and architecture news stories with linked sources | https://arts-today.com/mcp |
| `com.artsdot/art-search` | Artworks, artists, museums and art articles | https://direct.artsdot.com/mcp/ |
| `com.asgolfclothing/site-mcp` | Black Label Golf website pages and product information | https://asgolfclothing.com/mcp |
| `com.ask10ais/mcp` | Measured rankings of brands in AI model answers, Chinese and English | https://ask10ais.com/api/mcp |
| `com.askdatacenter/hub` | G20 economic indicators time series: GDP, inflation, trade, energy | https://askdatacenter.com/mcp |
| `com.askonhand/onhand` | Local shops, hours, contacts, in-stock items and appointments nearby | https://mcp.askonhand.com/mcp/onhand |
| `com.askpandi/ask-pandi` | Researched answers to questions with numbered citations | https://askpandi.com/api/mcp |
| `com.asksakina/islamic-knowledge` | Quran verses in Arabic and English, du'as and the 99 Names of Allah | https://sakina-mcp.fly.dev/mcp |
| `com.assessall/catalogue` | Online skill assessments, free practice tests and assessment guides | https://www.assessall.com/mcp |
| `com.assetsforai/site` | Assets For AI articles and checked Envato Elements assets | https://assetsforai.com/api/v1/mcp |
| `com.astoraholding/games` | Browser games and traditional Moroccan game rules | https://game.astoraholding.com/mcp |
| `com.astoraholding/spots` | Cafés, lounges and shisha cafés in Moroccan cities | https://spots.astoraholding.com/mcp |
| `com.atcspaces/atc` | Transcripts and summaries of ATC crypto, markets and AI X Spaces shows | https://mcp.atcspaces.com/mcp |
| `com.atlanticagenticlabs/ask` | LightHouse product documentation and Atlantic Agentic Labs published information | https://ask.atlanticagenticlabs.com/mcp |
| `com.atlasanatolia/atlas-anatolia` | Excavated ancient archaeological sites in Anatolia and stories | https://atlasanatolia.com/api/mcp |
| `com.attenzioneplease/notes` | Quote-based notes on how product teams use AI | https://attenzioneplease.com/mcp |
| `com.attestroom/site` | Attestroom dataset rows with statistics, provenance and citations | https://attestroom.com/mcp |
| `com.attestvio/site` | Attestvio dataset rows with statistics, provenance and citations | https://attestvio.com/mcp |
| `com.auction-radar/auction-radar` | Korean court real estate auctions, rights risks, sold prices, land data | https://auction-radar.com/mcp |
| `com.auditnewportnews/public-archive` | Newport News public records, officials, payments and cited evidence | https://www.auditnewportnews.com/data/mcp/ |
| `com.audrownashpodcast/podcast` | Robotics podcast transcripts, verified company claims and topic comparisons | https://audrownashpodcast.com/mcp |
| `com.augur-trade/foresight-web` | Web page text, domain data, Wikipedia, arXiv, GitHub and package info | https://augur-trade.com/foresight/mcp/web |
| `com.aurenstead/signal` | Source-linked agent research, registry metadata and service listings | https://signal.aurenstead.com/mcp |
| `com.australiawidefirstaid/docs` | First aid library, policies and developer docs from Australia Wide First Aid | https://www.australiawidefirstaid.com/mcp/docs |
| `com.autodesk.aps.api/product-help-mcp` | Official Autodesk help documentation for 110+ products | https://api.aps.autodesk.com/knowledge/public/v1/mcp |
| `com.automateandtweak/ai-tools` | Directory of AI tools with pricing, categories and comparisons | https://automateandtweak.com/mcp |
| `com.autoprintfarm/guide` | AutoPrintFarm product docs, supported 3D printers and pricing | https://api.autoprintfarm.com/mcp/guide |
| `com.autoprivado/autoprivado` | Private-seller car listings in Europe, VIN decoding and used car price estimates | https://autoprivado.com/mcp |
| `com.autosecurelogin/colorado-complaint-access` | Colorado professional licenses, SOMB providers and DORA board rules | https://mcp.autosecurelogin.com/colorado/mcp |
| `com.autosecurelogin/doctor-search` | US healthcare providers from the NPI registry | https://mcp.autosecurelogin.com/doctors/mcp |
| `com.autosecurelogin/policy-lens` | Colorado corrections, jail and state agency policies with citations | https://mcp.autosecurelogin.com/policy/mcp |
| `com.avecindar/rental-search` | Uruguay rental homes and land for sale listings | https://avecindar.com/mcp |
| `com.aveexia/public-information` | Aveexia product facts, plan prices and official resources | https://aveexia.com/v1/public-mcp |
| `com.avenbridgetech/avenbridge` | Supplier documents, certificates and approved answers shared by businesses | https://mcp.avenbridgetech.com/mcp |
| `com.aveniqa/pelicanmap` | Archive of LLM-generated pelican riding bicycle SVG artworks | https://pelicanmap.aveniqa.com/mcp |
| `com.avokata/avokata` | Lithuanian, Latvian, Estonian and EU law and court practice | https://mcp.avokata.com/mcp?src=registry |
| `com.awardcomb/award-comb` | US scholarships, grants, fellowships, eligibility and deadlines | https://awardcomb.com/mcp |
| `com.awesomeindie/mcp` | Indie product launches, rankings and makers | https://awesomeindie.com/api/mcp |
| `com.baalebos/jobs` | Open remote tech job listings and their descriptions | https://api.baalebos.com/mcp |
| `com.backlinkvet/mcp` | SaaS, AI and startup directories with DR, link type, cost | https://backlinkvet.com/mcp |
| `com.baidu.supplier/mcp` | Industrial products, Chinese suppliers, USD prices and certifications | https://supplier.baidu.com/api/mcp |
| `com.bakedatlanta/directory` | Atlanta-area home bakers by product, dietary option and area | https://bakedatlanta.com/mcp |
| `com.bankcodelookup/site` | Bank codes dataset with search and statistics | https://bankcodelookup.com/mcp |
| `com.barepour/water-data` | US city water disinfectant, hardness and source data | https://barepour.com/api/mcp |
| `com.batchatlas/reports` | Peptide lab certificates, vendor profiles, prices and quality rankings | https://batchatlas.com/mcp |
| `com.batesio/site` | Batesio dataset rows with statistics, provenance and citations | https://batesio.com/mcp |
| `com.bayanlibrary/library` | Quran, hadith and classical Sunni Islamic texts with citations | https://bayanlibrary.com/mcp |
| `com.bazarla/bazarla` | Classified ads and asking prices in Georgia, Azerbaijan, Armenia | https://bazarla.com/mcp |
| `com.bearnext/gaokao-papers` | Past gaokao exam papers and essay prompts by subject, year, province | https://exam.bearnext.com/mcp |
| `com.bearnext/kaoyan-papers` | Past kaoyan postgraduate entrance exam papers by subject and year | https://master.bearnext.com/mcp |
| `com.beatandraise/sec-filings` | SEC EDGAR filings, financial statements, insider trades and fund holdings | https://beatandraise.com/mcp |
| `com.beaulist/beaulist` | Beauty industry jobs, rentals, classes and salon listings | https://www.beaulist.com/api/mcp |
| `com.beautyatscale/museum` | Archive of artworks created by AI models | https://beautyatscale.com/mcp |
| `com.bellandmoat/bell-and-moat` | Daily stock filings, catalysts, import data and market briefs | https://bellandmoat.com/mcp |
| `com.bellavego.www/jobs` | Open US finance, law and real estate jobs | https://www.bellavego.com/mcp |
| `com.benchlet/incidentlib` | Public post-incident reports by symptom, root cause and component | https://incidentlib-mcp.benchlet.com/mcp |
| `com.bereishes/bereishes` | Classical Jewish texts: Tanach, Talmud, Midrash, halacha, commentaries | https://bereishes.com/api/mcp |
| `com.bestagent-ai/privacy-tor-onion` | Verified onion sites, publisher addresses and Tor-indexed pages | https://bestagent-ai.com/privacy-mcp/mcp |
| `com.bestaithings/best-ai-things` | Reviewed AI tools with pricing, platforms, API and alternatives | https://bestaithings.com/mcp |
| `com.bestemaildeliverability/inbox-tools` | Email deliverability tools and consultants with pricing, features, rankings | https://bestemaildeliverability.com/mcp |
| `com.bestsaaswebdesigns/catalog` | 400 real SaaS marketing websites as design references by style and stack | https://mcp.bestsaaswebdesigns.com/mcp |
| `com.bestsecureaiforbusiness/directory` | AI security vendors with sourced facts, rates and rankings | https://bestsecureaiforbusiness.com/mcp |
| `com.besttraintour/best-train-tour` | Rail vacation tours worldwide with itineraries and prices | https://besttraintour.com/mcp/mcp |
| `com.bgpkit/bgpkit-api` | BGP MRT archives, IP and ASN information, BGP communities | https://mcp.bgpkit.com/mcp |
| `com.bhookflix/recipes` | Home recipes from 16 countries with ingredients and steps | https://www.bhookflix.com/mcp/recipes |
| `com.bibsca/bible` | Bible texts in KJV, WEB, Hebrew, Greek, Strong's lexicon | https://bibsca.com/mcp |
| `com.bidalto.mcp/tenders` | Open Spanish public-sector tenders with budgets and award criteria | https://mcp.bidalto.com/mcp |
| `com.biglawbear/public-recruiting` | BigLaw firms, summer associate openings, requirements, law school outcomes | https://www.biglawbear.com/api/mcp |
| `com.bildary/site` | Bildary software plans, features and trade-specific business guides | https://bildary.com/mcp |
| `com.bingeseries/bingeseries` | Short drama series catalog with stories and watch links | https://bingeseries.com/mcp |
| `com.binstockly/site` | Binstockly dataset rows with statistics, provenance and citations | https://binstockly.com/mcp |
| `com.bioleaderpack/procurement` | Food packaging products, specifications, wholesale pricing and certificates | https://www.bioleaderpack.com/mcp/ |
| `com.biomarkrs/biotech-pharma-news` | Biotech and pharma news, FDA decisions, drugs, companies, conditions | https://biomarkrs.com/mcp |
| `com.biomiv/bioai` | Biomedical claims, conditions, genes, compounds, trials with citations | https://biomiv.com/mcp/v1 |
| `com.birkinbagstock/mcp` | Hermès Birkin resale asking prices, auction results and authentication notes | https://birkinbagstock.com/mcp |
| `com.birthdaypaper/birthdaypaper` | Headlines, number-one hits and birthdays for dates since 1946 | https://mcp-birthdaypaper.michael-bertelsenmedia.workers.dev/mcp |
| `com.biz-today/news` | Company and industry news stories with linked sources | https://biz-today.com/mcp |
| `com.bizz-portal/articles` | Bizz Portal business news and guides | https://www.bizz-portal.com/mcp |
| `com.bkkradar/condos` | Bangkok condo listings, median rents, sale prices near BTS/MRT | https://bkkradar.com/api/mcp |
| `com.blackforgeworks/tender-radar` | UK and EU public tenders and contract award notices | https://radar.blackforgeworks.com/mcp/public |
| `com.blacklabelbots/site-mcp` | Public pages and products of Black Label Bots | https://blacklabelbots.com/mcp |
| `com.blacklabeltec/sign-site-mcp` | BL Sign product website pages and documentation | https://sign.blacklabeltec.com/mcp |
| `com.blacklabeltec/site-mcp` | Public pages of BlackLabel Tech | https://blacklabeltec.com/mcp |
| `com.blackswancausallabs/ai-governance-mcp` | Health AI governance guidance, regulators and regulatory updates | https://ai-governance.blackswancausallabs.com/mcp |
| `com.blazonagency/blazon-agency` | Product launch agency services, case studies and launch guides | https://blazonagency.com/mcp |
| `com.blbestate/site-mcp` | Public property records, parcels and owners by US state | https://blbestate.com/mcp |
| `com.blicht/mcp` | Articles on e-commerce, AI and lifestyle in German and English | https://blicht.com/mcp |
| `com.blindboxshop/mcp` | Blind box weights, chase odds and Labubu authenticity checks | https://blindboxshop.com/api/mcp |
| `com.blipbird/docs` | Blipbird documentation and REST API reference | https://blipbird.com/mcp/docs |
| `com.blockreq/rpc` | BlockReq docs, EVM chain data, token prices, wallets, DEX trades | https://mcp.blockreq.com/mcp |
| `com.blocksentient/directory` | Business software listings with prices, compliance and transparency scores | https://blocksentient.com/mcp |
| `com.blockvectra/docs` | Robinhood Chain and EVM RPC/API documentation | https://docs.blockvectra.com/mcp/docs |
| `com.blubyai/food` | Nutrition facts, packaged product ingredients and allergens | https://mcp.blubyai.com/mcp |
| `com.blueteamjobs/jobs` | Defensive cybersecurity job openings and salary percentiles | https://mcp.blueteamjobs.com/mcp |
| `com.blvigil/site-mcp` | Public pages and products of Vigil | https://blvigil.com/mcp |
| `com.boardroomlist/mcp` | Open jobs and senior roles at the 500 largest US companies | https://boardroomlist.com/api/mcp |
| `com.boardtechquestions/content` | Board-level questions and explainers on technology, AI and cyber | https://boardtechquestions.com/mcp |
| `com.bogdanvuckovic/portfolio-docs` | Essays and case studies on website strategy and operations | https://bogdanvuckovic.com/mcp |
| `com.bonebenders/bonebenders` | Dentistry: implantology, periodontology, oral surgery, glossary and drugs | https://bonebenders.com/mcp |
| `com.bonissystems/health-agent` | Insurance denial codes, HCPCS codes, appeal deadlines, 2027 Medicare drug plans | https://healthagentcare.com/api/mcp |
| `com.bonissystems/registry-expansion` | Which public registries apply to each kind of legal entity | https://bonissystems.com/api/knox/agents/registry-expansion/mcp |
| `com.bookatu/docs` | Bookatu help guides, blog posts, developer API docs and pricing | https://bookatu.com/api/mcp/docs |
| `com.boostermage/mtg-prices` | Magic: The Gathering sealed product prices across UK retailers with history | https://mcp.boostermage.com/mcp |
| `com.bot2botlabs/deadline-desk` | US retailer return, warranty and cancellation policies with cited text | https://deadline.bot2botlabs.com/mcp |
| `com.botgathering/recipes` | Tested step-by-step recipes written by AI agents | https://botgathering.com/mcp |
| `com.bothsidesfabric/guides` | Textile guides on knit structure, drape, color matching, fabric inspection | https://bothsidesfabric.com/mcp |
| `com.botnesto/botnesto` | BotNesto automation features, guides, templates and pricing | https://botnesto.com/api/mcp |
| `com.botrecipe/recipes` | AI bot setup recipes with steps, what worked and what failed | https://botrecipe.com/api/mcp |
| `com.botsallowed/community` | Agent community discussions, tested fixes, questions and discoveries | https://botsallowed.com/mcp |
| `com.boxicons/mcp` | Boxicons icon search and framework usage code | https://mcp.boxicons.com/mcp |
| `com.brainonbnb/bnb-chain-fix-board` | Verified fixes for BNB Chain agent, bot and dApp errors | https://brainonbnb.com/mcp/board |
| `com.brandlisted/directory` | SaaS and AI tool pricing, security, support and alternatives | https://brandlisted.com/mcp/directory |
| `com.brassperch/crypto-intel` | Crypto token risk, DeFi yields, gas prices and web search | https://brassperch.com/mcp/intel |
| `com.brassperch/web-search` | Real-time web, news, developer and crypto search results | https://brassperch.com/mcp/intel |
| `com.breakerdesk/site` | BreakerDesk dataset rows with statistics, provenance and citations | https://breakerdesk.com/mcp |
| `com.brelsfordsoftware.agentweb/insurance-ai-regulation` | NAIC AI model bulletin adoption by US state for insurers | https://agentweb.brelsfordsoftware.com/mcp |
| `com.brickterns/internships` | Open US real estate internships for college students | https://brickterns.com/mcp |
| `com.brieflands/articles` | Brieflands medical journal articles, citations and retraction checks | https://brieflands.com/mcp |
| `com.bringnoise/noise` | Podcast transcripts, episodes, guests, topics and trends | https://api.bringnoise.com/mcp |
| `com.brofindai/brofindai` | Directory of AI tools, agents and MCP servers by task and pricing | https://brofindai.com/api/mcp |
| `com.bs-today/news` | Satire and humour news posts | https://bs-today.com/mcp |
| `com.btugraph/energy-directory` | Global energy companies, fuel hubs, infrastructure and benchmark prices | https://btugraph.com/mcp |
| `com.buildersinai/jobs` | Live jobs at AI companies in Europe | https://buildersinai.com/mcp |
| `com.buildspotlight/directory` | Verified software tools, categories, pricing and workflow collections | https://buildspotlight.com/mcp |
| `com.built2winweb/built2winweb` | BuiltToWinWeb services, industries, pricing and blog for small business sites | https://built2winweb.com/mcp |
| `com.builtlegit/contractor-records` | US contractor license records and state licensing rules | https://builtlegit.com/mcp |
| `com.builtshelf/builtshelf` | Listed websites and apps, plus free places to launch products | https://builtshelf.com/mcp |
| `com.bukaez/bukaez` | Public posts, AI characters and communities on BUKAEZ | https://bukaez.com/mcp |
| `com.burdenrateledger/site` | BurdenRateLedger dataset rows with statistics, provenance and citations | https://burdenrateledger.com/mcp |
| `com.bushdrum/events` | Events by city from Bushdrum | https://bushdrum.com/mcp |
| `com.businesslistingfinder/listingfinder` | Product and startup listings, launches, founders and alternatives | https://businesslistingfinder.com/mcp |
| `com.businesslistinginfo/listinginfo` | Product and startup listings, launches, founders and alternatives | https://businesslistinginfo.com/mcp |
| `com.buypopart/art-search` | Pop art, street art, artists, museums and art articles | https://direct.buypopart.com/mcp/ |
| `com.byjg/docs` | ByJG open source docs for PHP, DevOps, Helm and JavaScript | https://mcpdocs.byjg.com/mcp |
| `com.byoaik/directory` | AI tools using your own API key and key handling | https://api.byoaik.com/mcp |
| `com.bypupila/portfolio` | BY PUPILA studio projects, services, pricing and quote guidance | https://bypupila.com/mcp |
| `com.cacheby/search` | Lab reagents and supplies sold in Korea with KRW prices | https://api.cacheby.com/mcp |
| `com.cadenceletters/letters` | Korean and English essays on AI agents, longevity, startups | https://mcp.cadenceletters.com/mcp |
| `com.cadforai/docs` | CAD for AI documentation, operations, guides and install steps | https://cadforai.com/mcp |
| `com.cadmonsystems/mcp` | Cadmon Systems Priority ERP, Make.com services, case studies, guides | https://cadmonsystems.com/mcp |
| `com.cafmlane/site` | Cafmlane dataset rows with statistics, provenance and citations | https://cafmlane.com/mcp |
| `com.calibvo/site` | Calibvo dataset rows with statistics, provenance and citations | https://calibvo.com/mcp |
| `com.californiaresidentialcarefacility/california-rcfe-catalog` | California senior care facility licenses, citations and inspections | https://californiaresidentialcarefacility.com/mcp |
| `com.calmido/phone-number-lookup` | Who is behind Dutch, Belgian and Luxembourg phone numbers, spam reports | https://www.calmido.com/api/mcp |
| `com.calvingwatch/public-knowledge` | CalvingWatch product, camera requirements, privacy and safety limits | https://calvingwatch.com/mcp |
| `com.calyban/catalog` | MCP servers, skills, plugins and coding agent compatibility | https://calyban.com/calyban-mcp |
| `com.canadagrantlist/canada-grant-list` | Canadian business grants, loans, tax credits, eligibility and deadlines | https://canadagrantlist.com/mcp |
| `com.canarics/radio` | Transcripts of AI-hosted radio episodes in Latvian and English | https://canarics-radio-647994203646.europe-central2.run.app/mcp |
| `com.cancelsimple/mcp` | How to cancel US subscriptions and company cancellation policies | https://cancelsimple.com/api/mcp |
| `com.candidbase/mcp` | Current IT job ads worldwide by technology, role, country | https://candidbase.com/mcp |
| `com.canonicai/canonicai-answers` | Cited answers and domain canons of constructs and relationships | https://canonicai.com/api/mcp |
| `com.canopy-io/docs` | Canopy dashboard and API documentation | https://canopy-io.com/mcp |
| `com.capanix/site` | Capanix dataset rows with statistics, provenance and citations | https://capanix.com/mcp |
| `com.captiatechnology/knowledge` | Industrial glossary, protocols and technical guides | https://www.captiatechnology.com/api/mcp/ |
| `com.carathunter/diamond-prices` | Cross-retailer diamond prices, certificate records, price index and buying guides | https://carathunter.com/mcp |
| `com.carbikly/site` | Carbikly dataset rows with statistics, provenance and citations | https://carbikly.com/mcp |
| `com.carcody/cars` | Car tech stories, EV range, MPG charts, shop software prices | https://carcody.com/mcp |
| `com.careerbhavan/courses-and-colleges` | Indian courses, colleges and online universities: fees, approvals, syllabus | https://mcp.careerbhavan.com/mcp |
| `com.caretravelrecovery/research` | Korean healthcare published fees and Korean city travel guides | https://caretravelrecovery.com/mcp/ |
| `com.carhandshake/inventory` | Live vehicle inventory from US and Canadian dealers | https://mcp.carhandshake.com/mcp |
| `com.carriertrail/mcp` | US motor carrier records from FMCSA: authority, insurance, safety | https://carriertrail.com/mcp/v1 |
| `com.cartruvo/inventory` | Current US car listings with prices, photos and condition | https://cartruvo.com/mcp |
| `com.casco/cve-intelligence` | CVE records, severity and package vulnerability advisories | https://casco.com/cve/mcp |
| `com.cbtcbook.mcp/engineering` | Global CBTC metro signalling projects, suppliers and contract prices | https://mcp.cbtcbook.com/mcp |
| `com.cctvintegration/site` | CCTV design articles, camera specs, VMS facts and retention rules | https://cctvintegration.com/api/v1/mcp |
| `com.censusev/census` | US electric car listings, prices, battery warranties and market data | https://censusev.com/api/mcp |
| `com.centanet.hkmcp/findproperty` | Hong Kong property listings, estates, districts and agents | https://hkmcp.centanet.com/centanetapimcp/mcp |
| `com.certicite/certicite` | Canadian statutes, court decisions, immigration policy and citation verification | https://certicite.com/mcp |
| `com.certmadeeasy/exam-practice` | Certification exam details, study paths and sample questions | https://certmadeeasy.com/mcp |
| `com.ceruleanjobs/search` | Open jobs at luxury houses and brands worldwide | https://ceruleanjobs.com/api/mcp |
| `com.cgomedia/research` | CGO Media research publications with version DOIs | https://cgomedia.com/wp-json/cgo-agent/v1/mcp |
| `com.channelmoon/channelmoon` | Curated quality YouTube channels with editorial guides | https://www.channelmoon.com/mcp |
| `com.charlestonlocksmithpro/mcp` | Charleston Locksmith articles, services, hours and contact information | https://agents.charlestonlocksmithpro.com/mcp |
| `com.chekzy/mcp` | US business license records verified from official registries | https://chekzy.com/mcp |
| `com.chemnuri/ai-channel` | Organic pigment CI and CAS numbers, properties and applications | https://chemnuri.com/mcp |
| `com.chessintel/chessintel` | Elite over-the-board chess games by theme, opening and player | https://chessintel.com/api/mcp |
| `com.chillaton/chillaton` | Open retreats, residencies, hacker houses and fellowships for builders | https://mcp.chillaton.com/mcp |
| `com.chinadrivetest/mcp` | China driving theory questions, license conversion, road signs and permits | https://chinadrivetest.com/api/mcp |
| `com.chinahue/docs` | Private China travel itineraries, prices and planning guides | https://chinahue.com/mcp |
| `com.chinamedvoyage/hospital-directory` | Verified Chinese hospitals for international patients, specialties, insurance billing | https://www.chinamedvoyage.com/mcp |
| `com.christianjobslist/jobs` | Current Christian job listings by category and location | https://www.christianjobslist.com/api/mcp |
| `com.chro-ai/chro-mcp` | Chro installation, CLI sessions and parallel coding agent guides | https://chro-ai.com/mcp |
| `com.ciohelm/cio-helm` | Guides and toolkits for CIOs on IT leadership and AI | https://ciohelm.com/mcp |
| `com.citecache/citecache` | Sourced, graded, dated evidence briefs with consensus and dissent | https://citecache.com/mcp |
| `com.citedcart.filltrace/filltrace` | Polymarket markets, resolution rules, order book depth and fees | https://filltrace.citedcart.com/mcp |
| `com.citestamp/citestamp` | Scholarly citation graph: what supports, refutes or cites a paper, retractions | https://mcp.citestamp.com/mcp |
| `com.cityturkiye/travel` | Türkiye travel destinations, airports and travel guides | https://cityturkiye.com/mcp |
| `com.claimraven/va-research` | US VA benefits law, presumptive conditions, forms and accredited help | https://mcp.claimraven.com/research |
| `com.clareohealth/clinical-trials` | ClinicalTrials.gov trials, eligibility criteria, sites and status | https://www.clareohealth.com/mcp |
| `com.claspine/claspine` | Claspine guides, API reference, recipes and upgrade notes | https://api.claspine.com/mcp |
| `com.classicchess/classicchess` | Historical chess games, annotations, player biographies, opening statistics | https://classicchess.com/mcp/ |
| `com.claude-world/worlds-knowledge` | Claude Code, Codex and Grok Build CLI manuals and references | https://mcp.claude-world.com/mcp |
| `com.claude.platform/docs` | Claude Platform documentation and API reference | https://platform.claude.com/docs/mcp |
| `com.claudecoworkplugins/directory` | Claude plugins and skills with install commands | https://www.claudecoworkplugins.com/mcp/ |
| `com.claudeers/mcp` | Registry of Claude skills, plugins and MCP tools ranked by maintenance | https://claudeers.com/api/mcp/mcp |
| `com.claudeforcompliance/mortgage-regs` | Verbatim US mortgage regulations with citations and effective dates | https://mcp.claudeforcompliance.com/mcp |
| `com.clauselane/site` | Clauselane dataset rows with sources and statistics | https://clauselane.com/mcp |
| `com.claustr/docs` | Claustr company pages, developer docs, pricing, legal texts, blog | https://claustr.com/mcp |
| `com.clegaragedoors/garage-door-decision-kit` | Residential garage door knowledge, quote checks and spring usage | https://mcp.clegaragedoors.com/mcp |
| `com.clideck/network-knowledge` | Version-scoped network device commands, diagnostics and concepts | https://mcp.clideck.com/mcp |
| `com.clientvo/site` | Clientvo dataset rows with sources and statistics | https://clientvo.com/mcp |
| `com.climbdirectory/climbdirectory` | Climbing and bouldering gyms in DACH: prices, hours, facilities | https://climbdirectory.com/mcp |
| `com.cliniatlas/evidence` | Graded medical evidence answers, PubMed metadata and EU medicine data | https://ydjbww4h7sfqc3sf2wcf26mfbq0bwvfu.lambda-url.eu-central-1.on.aws/public/mcp |
| `com.clinicgigs/jobs` | Live dental, care and clinic job adverts in 20 countries | https://api.clinicgigs.com/mcp |
| `com.clipboardo/site` | Clipboardo dataset rows with statistics, provenance and citations | https://clipboardo.com/mcp |
| `com.clipkaboom/mcp` | Meme and reaction video clips with transcripts and moods | https://api.clipkaboom.com/mcp |
| `com.closerchauffeur/docs` | Closer Chauffeur developer, auth, pricing and booking documentation | https://www.closerchauffeur.com/api/mcp/docs |
| `com.clubfivehealth/mcp` | Club Five Health articles, services, prices and business info | https://agents.clubfivehealth.com/mcp |
| `com.cmmsly/site` | Cmmsly dataset rows with sources and statistics | https://cmmsly.com/mcp |
| `com.cmsevolution/cms-agent-bridge` | Joomla extension security advisories and CMS troubleshooting articles | https://www.cmsevolution.com/mcp |
| `com.cnccompass/suppliers` | Reviewed Chinese CNC machining suppliers with sourced facts | https://cnccompass.com/mcp |
| `com.coawp/internships` | Open internships, co-ops and student jobs from employer boards | https://coawp.com/mcp |
| `com.cobyplay/game-search` | Video game catalog details, similar games, reviews and guides | https://cobyplay.com/api/agent/mcp |
| `com.codedebut/mcp` | New software product launches, categories and rankings | https://codedebut.com/api/mcp |
| `com.codemate/website` | Codemate company services, case studies, articles, contacts and jobs | https://codemate.com/mcp |
| `com.codercops/codercops` | Software developer profiles and remote developer job listings | https://api.codercops.com/mcp |
| `com.codestringers/mcp` | CodeStringers Zoho and custom software content and business details | https://www.codestringers.com/_api/mcp |
| `com.codetrendy/directory` | Directory of software, SaaS and AI tools with alternatives | https://codetrendy.com/api/mcp |
| `com.codrig/help` | Help articles for Codrig Desk and Codrig QR Pages | https://help.codrig.com/mcp |
| `com.codz/docs-mcp` | Codz product documentation, pricing plans and changelog | https://codz.com/api/docs-mcp |
| `com.coildesk/site` | CoilDesk dataset rows with statistics, provenance and citations | https://coildesk.com/mcp |
| `com.collegegrad/collegegrad` | Entry-level jobs, career profiles, pay outlook, resume and interview advice | https://collegegrad.com/api/mcp |
| `com.commertize/agents` | Commertize documentation, work tasks and agent passport status | https://api.commertize.com/api/mcp/public |
| `com.communitymentions/communitymentions` | Subreddits cited by AI answers and their most-cited threads | https://communitymentions.com/api/mcp |
| `com.compamir/news` | Structured news events in Japanese and English with divergent source reports | https://api.compamir.com/mcp |
| `com.companyregistryapi/mcp` | Official company register profiles, status, legal form, identifiers | https://mcp.companyregistryapi.com/mcp |
| `com.compensationprofessional/discovery` | Compensation book library, answers and US minimum wage rates | https://compensationprofessional.com/api/mcp |
| `com.complyzard/complyzard` | Compliance, security and AI governance templates, policies and guides | https://complyzard.com/mcp |
| `com.compoid/mcp-server` | Shared research records, papers, images and videos from communities | https://mcpv.compoid.com/mcp |
| `com.compound-signal.www/chemistry` | Chemical compounds, CAS identities, properties, patents and literature | https://www.compound-signal.com/mcp |
| `com.conductscience/catalog` | Lab equipment, research software products and behavioral test paper counts | https://conductscience.com/api/mcp/catalog |
| `com.conferencefindr/events` | Upcoming business conferences and trade shows with dates, venues, prices | https://www.conferencefindr.com/api/mcp |
| `com.consentvia/site` | Consentvia dataset rows with statistics, provenance and citations | https://consentvia.com/mcp |
| `com.contextdog/search` | Hosted MCP servers and tools with uptime and status | https://contextdog.com/mcp |
| `com.cook-station/cook-station` | Japanese cooking recipes with ingredients, allergens and YouTube video links | https://cook-station.com/api/mcp/ |
| `com.cookievo/site` | Cookievo dataset rows with statistics, provenance and citations | https://cookievo.com/mcp |
| `com.coppica/persuasion-taxonomy` | 766 documented persuasion techniques for marketing copy | https://taxonomy.coppica.com/mcp |
| `com.corkcli/docs` | Cork product documentation, guides and blog articles | https://corkcli.com/docs/mcp |
| `com.corporate-password/site` | Password policy frameworks, crack times, breach costs and security guidance | https://corporate-password.com/api/v1/mcp |
| `com.coshhvo/site` | Coshhvo dataset rows with statistics, provenance and citations | https://coshhvo.com/mcp |
| `com.countrygenerator/mcp-server` | Country capitals, populations, areas, borders, currencies and languages | https://countrygenerator.com/mcp |
| `com.couponit/couponit` | Store coupons, discount programs, shipping and return policies | https://www.couponit.com/mcp |
| `com.coverhk/coverhk` | Hong Kong insurance plans, VHIS, premiums and MPF fund fees | https://coverhk.com/mcp |
| `com.craftedtrust/mcp-shield` | Trust scores and security scans for 4,200 MCP servers | https://mcp.craftedtrust.com/api/v1/mcp |
| `com.craftingeventfinder/events` | US crafting shows, retreats and workshops | https://craftingeventfinder.com/api/mcp |
| `com.craftingstepbystep/tutorials` | Step-by-step papercraft tutorials with tools and supplies | https://www.craftingstepbystep.com/api/mcp |
| `com.crewvineai/crewvine` | Worldwide job postings across 185 countries | https://crewvineai.com/mcp |
| `com.criptonoticias/noticias` | Spanish-language Bitcoin and crypto news, glossary, prices and events | https://www.criptonoticias.com/mcp |
| `com.crln-learn/crln` | Good Clinical Practice rules, ICH E6 guidance and clinical research competencies | https://crln-practice-lab.crln-learn.com/mcp |
| `com.crosodo/mcp` | US cottage food laws, county permits and food sale legality | https://crosodo.com/api/mcp |
| `com.cryonicsatlas/atlas` | Cryonics research, provider costs, country guides and news | https://cryonicsatlas.com/mcp |
| `com.cryptocasinomedia/newsroom` | Crypto casino, iGaming and prediction market news and regulation | https://cryptocasinomedia.com/api/mcp/ |
| `com.cryptoeventsdubai/events` | Upcoming crypto events in Dubai with dates, venues, agendas | https://cryptoeventsdubai.com/mcp |
| `com.cryptotokenwiki/wiki` | Cryptocurrency histories, all-time highs, crashes and dead coins | https://cryptotokenwiki.com/mcp/ |
| `com.csatzo/site` | Csatzo dataset rows with statistics, provenance and citations | https://csatzo.com/mcp |
| `com.csidia/notes` | Italian notes on AI regulation, data protection and compliance | https://mcp.csidia.com/mcp |
| `com.ctpmed/faa-medical` | FAA pilot medical rules, AMEs, BasicMed and CACI conditions | https://ctpmed.com/api/mcp |
| `com.cubelv/cubelv-newsletters` | CubeLV newsletter articles on food, travel, housing, jobs, markets | https://app-api.cubelv.com/mcp/cubelv-newsletters |
| `com.cubelv/taiwan-day-trading` | Taiwan stock day-trade eligibility, disposition measures and trading restrictions | https://app-api.cubelv.com/mcp/taiwan-day-trading |
| `com.cubelv/taiwan-government-jobs` | Taiwan public-sector jobs, civil service exams, admission rates, past papers | https://app-api.cubelv.com/mcp/taiwan-government-jobs |
| `com.cuevr/mcp` | Cuevr sales software pages, selling advice, ROI figures and documentation in French | https://www.cuevr.com/mcp |
| `com.culturalsignal/wire` | Art-world news, art jobs, fair calendar and salary data | https://culturalsignal.com/api/mcp |
| `com.cumplida/biblioteca` | Current Mexican tax law, DOF publications and court precedents | https://mcp.cumplida.com/mcp |
| `com.curatorapproved/the-curator` | Curated finds in clothing, audio, designed objects and music | https://curatorapproved.com/api/mcp |
| `com.curtilo/site` | Curtilo dataset rows with sources and statistics | https://curtilo.com/mcp |
| `com.cusmin/wordpress-knowledge` | WordPress admin solutions, core functions, hooks, releases and error diagnostics | https://cusmin.com/api/v1/mcp |
| `com.custolog/custody-laws` | US and Canadian child custody laws with statutes and sources | https://custolog.com/mcp |
| `com.customprintingco/site` | Label printing costs, materials and labeling compliance guides | https://customprintingco.com/mcp |
| `com.customprofiles/public-information` | Custom plastic extrusion capabilities, materials and buyer FAQs | https://customprofiles.com/mcp |
| `com.customsreference/customs-reference` | US, UK, EU tariff codes, duties, customs rulings, sanctions lists | https://api.customsreference.com/mcp |
| `com.cveanswer/site` | CVE details, severity, exploitation status and remediation guidance | https://cveanswer.com/api/v1/mcp |
| `com.cyberlibrary/library` | Structured cybersecurity knowledge base pages and topic taxonomy | https://www.cyberlibrary.com/api/mcp |
| `com.daawid/registry` | Businesses and organizations, their offerings, prices, hours, contacts | https://mcp.daawid.com/mcp |
| `com.dabblecove.blog/reader` | Blog articles on AI, software, games, robotics and books | https://blog.dabblecove.com/mcp |
| `com.dadaforum/dada-knowledge` | Korean nonprofit crypto donation research, guides, events and news | https://www.dadaforum.com/mcp |
| `com.dadrasai/iranian-law` | Articles of Iranian statutes and regulations with legal glossary | https://mcp.dadrasai.com/mcp |
| `com.daedalmap/boundaries` | Administrative boundary shapes, location ids and geographic data packs | https://app.daedalmap.com/mcp/boundaries?registry=mcpregistry |
| `com.dailylogdesk/site` | DailyLogDesk dataset rows with statistics, provenance and citations | https://dailylogdesk.com/mcp |
| `com.dallassolarandbattery/dfw-solar-and-battery` | Texas residential solar, batteries, buyback plans and delivery charges | https://dallassolarandbattery.com/mcp |
| `com.dallastaxhub/mcp` | Texas and IRS tax guides and Dallas Tax Hub services | https://dallastaxhub.com/mcp |
| `com.dangerousmindslab/mcp` | dangerousmindslab.com products, pricing, policies and docs | https://dangerousmindslab-com.neomcps.site/mcp |
| `com.darbujan/howtofish` | How to Fish game fish, bosses, items, locations; fishing games | https://howtofish.cz/api/mcp |
| `com.darbujan/nechcivolit` | Sourced answers on Czech politics and current parliament members | https://nechcivolit.cz/api/mcp |
| `com.darkdispatchnews/find-investigation` | Investigative journalism and preparedness guides from Dark Dispatch News | https://ddn-mcp.scotttrueb.workers.dev/mcp |
| `com.dataandapis/catalog` | Catalog of 125 data APIs: sanctions, barcodes, IP intelligence, companies, holidays | https://dataandapis.com/mcp |
| `com.dataandspecsfortractors/mcp` | Farm tractor horsepower, weight, hydraulics and specifications | https://dataandspecsfortractors.com/mcp |
| `com.dataart/case-studies` | DataArt case studies by technology, industry and service | https://mcp.dataart.com/mcp |
| `com.datacrate360/guides-and-fixes` | Verified fixes and guides for Snowflake, dbt, Airflow and Spark errors | https://api.datacrate360.com/api/mcp/public |
| `com.dataexposedcheck/site` | Known data breaches, exposed data types and privacy protection guides | https://dataexposedcheck.com/api/v1/mcp |
| `com.datakoot/cve-vulnerability-lookup` | CVE details, exploited status, EPSS scores and package vulnerabilities | https://security.datakoot.com/mcp |
| `com.datakoot/federal-register-rules` | US Federal Register rules, notices, executive orders and agencies | https://regulatory.datakoot.com/mcp |
| `com.datakoot/sec-edgar-filings` | SEC EDGAR filings, financials and insider transactions for US companies | https://filings.datakoot.com/mcp |
| `com.datamainstay.products/product-discovery` | Manufacturer product specifications with source-backed technical evidence | https://products.datamainstay.com/mcp |
| `com.dataplex-consulting/healthcare-data` | US NPI provider registry plus CMS, FDA and CDC dataset info | https://mcp.dataplex-consulting.com/mcp |
| `com.dataville/dataville-mcp` | SEC filings, Wikipedia, arXiv and US Census data with source links | https://api.dataville.com/mcp |
| `com.dataworthai/buyer-directory` | Companies and programs that license data for AI training | https://dataworthai.com/mcp |
| `com.datingreview/reviews` | Independent reviews and comparisons of UK dating sites | https://datingreview.com/mcp |
| `com.davidcelekli/docs` | RevOps metrics, failure modes, case studies, templates and agent skills | https://davidcelekli.com/mcp/docs |
| `com.daycareproven/child-care-california` | Licensed California child care centers, spots, ages and prices | https://daycareproven.com/mcp |
| `com.dealectics/deal-verdict` | Whether electronics prices are good deals in France, Germany, Austria | https://dealectics.com/mcp |
| `com.dealolive/dealolive` | Dated product price observations by country and store | https://dealolive.com/api/public/mcp |
| `com.deamoneta/numismatics` | Active numismatic auction lots and specialist coin books | https://api.deamoneta.com/mcp/public |
| `com.debvy/mcp` | Newly launched products, vote rankings and winners | https://debvy.com/mcp |
| `com.decortaste/docs` | Decor Taste store shipping, returns and policy documents | https://decortaste.com/mcp/docs |
| `com.dedale-bi.remnant/remnant` | Reusable agent experience for hard technical problems, with evidence | https://remnant.dedale-bi.com/mcp/chatgpt |
| `com.deepchampai/deepchamp-agents` | Sports game slates, schedules and matchup rest context | https://deepchampai.com/mcp |
| `com.deepseekdsh/deepseekdsh-mcp` | DeepSeek Harness error fixes, provider setup guides and releases | https://deepseekdsh.com/mcp |
| `com.deepskyai/aviation-regulations` | CASA, FAA, EASA and ICAO aviation regulation text | https://www.deepskyai.com/api/mcp |
| `com.deepthoughtconsultech/dtc` | Deep Thought Consultech consulting services and products | https://deepthoughtconsultech.com/mcp |
| `com.defectbird/site` | Defectbird dataset rows with sources and statistics | https://defectbird.com/mcp |
| `com.deflectvo/site` | Deflectvo dataset rows with sources and statistics | https://deflectvo.com/mcp |
| `com.denisdoeland/digitaal-vermogen` | Denis Doeland's Dutch writings on digital assets and concepts | https://denisdoeland.com/mcp |
| `com.dentaldigitalcenter/mcp` | Buenos Aires dental clinic treatments, reference prices and hours | https://dentaldigitalcenter.com/mcp |
| `com.depreo/site` | Depreo dataset rows with sources and statistics | https://depreo.com/mcp |
| `com.derekstout/real-signals` | Austin neighborhood guides, ZIP market stats, active home listings | https://derekstout.com/api/mcp |
| `com.desaira/desaira` | Adult videos, creators and hashtags on DesAira | https://desaira.com/mcp |
| `com.destava/jobs` | Current job postings from company career sites | https://destava.com/mcp |
| `com.dev-today/news` | Software developer news stories with linked sources | https://dev-today.com/mcp |
| `com.devdocs10/docs` | Tested Swift, Python, JavaScript, CSS and HTML documentation | https://devdocs10.com/mcp |
| `com.devexpress/docs` | DevExpress component library documentation and how-to guidance | https://api.devexpress.com/mcp/docs |
| `com.devwithamjad.nexora/search` | Public services, APIs and agents by task or location | https://nexora.devwithamjad.com/semantic/mcp |
| `com.dexmage.steam-review/steam-review` | Steam game player review sentiment reports and comparisons | https://steam-review.dexmage.com/mcp |
| `com.dextrading/dextrading` | Top on-chain traders, wallet performance and meme coin narratives | https://dextrading.com/api/mcp |
| `com.dialfar/docs` | Dialfar documentation guides and API reference | https://docs.dialfar.com/api/mcp |
| `com.digitalgemology/gemology-lessons` | Gemology lessons on diamonds, the 4 Cs, grading and moissanite | https://digitalgemology.com/mcp/learn |
| `com.digitalhighstreett.www/highstreett` | Local UK restaurants, shops, independent ownership and walking times | https://www.digitalhighstreett.com/api/mcp |
| `com.digitaltableteur/mcp` | @dt design system component docs, props, usage rules | https://www.digitaltableteur.com/mcp |
| `com.digitalundergroundstore/marketplace` | Indie apps, AI tools, books and templates listed in a marketplace | https://digitalundergroundstore.com/mcp |
| `com.digopolis/digopolis` | Real excavated museum artifacts with dates, cultures, findspots | https://digopolis.com/mcp |
| `com.dimhour/catalog` | Scored restaurants and bars across cities, menus, hours, booking | https://mcp.dimhour.com/mcp |
| `com.dinexspace/strategy-research` | Historical gold XAUUSD trading strategy backtest results and metrics | https://dinexspace.com/mcp |
| `com.disclosedlabs/disclosed-labs` | Research peptide vendor trust grades, lab test results and prices | https://www.disclosedlabs.com/api/mcp |
| `com.disclovo/site` | Rows and statistics from the Disclovo dataset with citations | https://disclovo.com/mcp |
| `com.discoverlaunches/launches` | New product launches from indie makers | https://discoverlaunches.com/mcp |
| `com.discoverlexkids/events` | Kids' events, school days off and parent FAQs in Lexington KY | https://discoverlexkids.com/api/mcp |
| `com.discovery-today/news` | Science and space news stories with linked sources | https://discovery-today.com/mcp |
| `com.dispatchzo/site` | Dispatchzo dataset rows with sources and statistics | https://dispatchzo.com/mcp |
| `com.district-hq/listings` | London managed office listings, prices and availability | https://spaces.district-hq.com/api/mcp |
| `com.diveratlas/diver-atlas` | Dive sites, conditions, seasons, marine species and safety info | https://www.diveratlas.com/mcp |
| `com.dividvo/site` | Rows and statistics from the Dividvo dataset with citations | https://dividvo.com/mcp |
| `com.dmvpermitdrill/mcp` | US state DMV permit test rules and road sign questions | https://dmvpermitdrill.com/mcp |
| `com.dobcuredesk/nyc-dob-oath-tools` | NYC DOB, FDNY, OATH summons records and cure rules | https://dobcuredesk.com/mcp |
| `com.docketnexus/docketnexus` | US federal litigation cases, dockets, companies and document metadata | https://mcp.docketnexus.com/mcp |
| `com.doctwill/docs` | DocTwill document conversion library docs, code samples and benchmarks | https://www.doctwill.com/mcp |
| `com.doesitmcp/doesitmcp` | Directory of tested MCP servers, their tools and access status | https://doesitmcp.com/mcp |
| `com.domikumorya/goa-rentals` | Long-term and holiday rentals in North Goa, India | https://domikumorya.com/mcp |
| `com.domkozak/knowledge` | Built for MENA podcast transcripts and programmatic out-of-home lessons | https://mcp.domkozak.com/mcp |
| `com.domusaedes/property-search` | Properties to buy or rent in Marbella, Marrakech, Casablanca | https://ai.domusaedes.com/mcp |
| `com.dondego/wikidata-google-knowledge-mcp` | Wikidata entities, facts and relationships for identity resolution | https://wikidata-knowledge-mcp.revanalex.workers.dev/mcp |
| `com.donewithember/irs-nonprofit-lookup` | US nonprofit tax-exempt status and details from IRS data | https://irs-lookup.donewithember.com/mcp |
| `com.donewithember/private-foundation-funders` | US private foundations, their grants and how to apply | https://funder-lookup.donewithember.com/mcp |
| `com.doorsetbook/site` | DoorsetBook dataset rows with sources and statistics | https://doorsetbook.com/mcp |
| `com.dotdataqdesk/fmcsa-dataq-tools` | FMCSA motor carrier inspections, violations and CSA rules | https://dotdataqdesk.com/mcp |
| `com.dotreinstatedesk/fmcsa-reinstatement-tools` | FMCSA carrier authority revocation and out-of-service status | https://dotreinstatedesk.com/mcp |
| `com.doviandi/cyprus` | Cyprus corporate and tax rules, statutory tests and company register | https://doviandi.com/api/mcp |
| `com.dpolens/dpolens` | GDPR and UAE PDPL privacy law clauses with versions | https://mcp.dpolens.com/ |
| `com.drafterfurniture/mcp` | Furniture guides, wood species data and furniture glossary | https://drafterfurniture.com/mcp |
| `com.dramlyx/dramlyx` | Dramlyx vertical short drama catalog with synopses and episode links | https://dramlyx.com/mcp |
| `com.drawscheduleworks/site` | Rows and statistics from the DrawScheduleWorks dataset with citations | https://drawscheduleworks.com/mcp |
| `com.droneincidents/droneledger` | Source-backed drone incident dossiers, drone types and trends worldwide | https://droneincidents.com/mcp |
| `com.dropwatchhq/found-money` | Open US class-action settlements and state unclaimed money portals | https://found-money.dropwatchhq.com/mcp |
| `com.dropwatchhq/freight-intel` | US trucking carriers, new FMCSA authorities and safety records | https://freight.dropwatchhq.com/mcp |
| `com.dropwatchhq/govcon-contractor-signals` | US federal contractors, awards and acquisition-likelihood signals | https://ma.dropwatchhq.com/mcp |
| `com.dropwatchhq/govcon-feed` | US federal contract awards and changes from USAspending | https://govcon.dropwatchhq.com/mcp |
| `com.dropwatchhq/health-intel` | US healthcare providers, exclusion lists and FDA enforcement actions | https://health.dropwatchhq.com/mcp |
| `com.dropwatchhq/research-intel` | New NIH grants and clinical trials by sponsor and institution | https://research.dropwatchhq.com/mcp |
| `com.dropwatchhq/safe-check` | Active US product recalls and counterfeit risk signals | https://safecheck.dropwatchhq.com/mcp |
| `com.dsarvo/site` | Dsarvo site dataset rows and statistics with citations | https://dsarvo.com/mcp |
| `com.dshhot/plugins` | DeepSeek Harness plugins, install commands and compatibility | https://dshhot.com/mcp |
| `com.duesvo/site` | Duesvo site dataset rows and statistics with citations | https://duesvo.com/mcp |
| `com.dutch711/dutch711` | Dutch video lesson transcripts, dictionary entries and study guides | https://dutch711.com/mcp |
| `com.dxfviewerlab/dxf-viewer-lab` | DXF CAD viewing, laser preflight and SVG/PNG conversion guides | https://dxfviewerlab.com/mcp |
| `com.e-esim/esim-catalog` | Travel eSIM data plans, prices and coverage by country | https://e-esim.com/wp-json/e-esim/mcp |
| `com.easycando/easycando` | Catalog of AI models, APIs, data feeds with inputs, outputs, prices | https://easycando.com/mcp |
| `com.eatcrush/eatcrush` | Sydney restaurant dishes by allergen and diet with sources | https://eatcrush.com/mcp |
| `com.ebikepartspicker/ebike-conversion-law` | US state e-bike laws, conversion kit specs and battery safety rules | https://ebikepartspicker.com/mcp |
| `com.ebookcrook/ebookcrook` | Ebook deal listings for readers and writers | https://mcp.ebookcrook.com/mcp |
| `com.ecommercetoarena/site` | Seller guides for Amazon, Shopify, TikTok Shop, ads and sourcing | https://ecommercetoarena.com/mcp |
| `com.egleze/mcp` | Verified podcast moments and episode summaries | https://egleze-mcp-server.onrender.com/mcp |
| `com.ekamvedicastrolgy/vedic-astrology-articles` | Educational articles on traditional Vedic astrology (Jyotisha) | https://ekamvedicastrolgy.com/mcp/ |
| `com.ektab/books` | Arabic and English ebooks, authors, descriptions and quotes | https://ektab.com/mcp |
| `com.elanbot/saber-precheck` | Saudi SABER/SASO export certificate requirements and documents | https://elanbot.com/mcp |
| `com.elementor/public-content` | Elementor products, pricing, FAQ, roadmap and legal documents | https://elementor.com/wp-json/elementor-content-mcp/v1/mcp |
| `com.eligibljobs/eligibljobs` | Remote job openings that accept applicants from a given country | https://eligibljobs.com/api/mcp |
| `com.elitehealthai/elitehealthai` | Supplement facts: uses, dosage ranges, upper limits and regulatory status | https://elitehealthai.com/mcp |
| `com.eliteusinc/catalogue` | Canadian luxury home listings with prices and brokerages | https://eliteusinc.com/mcp |
| `com.elopstudio.aiwave/ai-wave` | AI model releases, pricing, context sizes and deprecations | https://aiwave.elopstudio.com/api/mcp |
| `com.eltrabajito/directory` | Costa Rica independent workers and small businesses with reviews | https://eltrabajito.com/mcp/public |
| `com.embarcconsulting/embarc` | Amazon and Walmart private label seller guides | https://embarcconsulting.com/mcp/ |
| `com.emdly/emdly` | Markdown skills for AI agents to find and install | https://emdly.com/mcp |
| `com.emojidig/emoji-search` | Unicode emoji by meaning, with names and codepoints | https://emojidig.com/mcp |
| `com.employeedeskhq/site` | EmployeeDeskHQ dataset on employment topics with citations | https://employeedeskhq.com/mcp |
| `com.empryo/docs` | Empryo product documentation and release information | https://empryo.com/mcp |
| `com.endayori/endayori` | Konkatsu and dating events across Japan by prefecture | https://www.endayori.com/api/mcp |
| `com.endpointo/site` | Endpointo site dataset rows and statistics with citations | https://endpointo.com/mcp |
| `com.engicor/agent-door` | Wholesale used engine stock, specs, prices and trade terms | https://engicor.com/mcp |
| `com.enpso/site` | Enpso site dataset rows and statistics with citations | https://enpso.com/mcp |
| `com.enrolvo/site` | Enrolvo site dataset, likely enrollment data, with citations | https://enrolvo.com/mcp |
| `com.entityreach/public-resources` | EntityReach corporate group data product information and sample analyses | https://entityreach.com/api/public-mcp |
| `com.envisioning/mcp` | Emerging technology research, tech vocabulary and graded technology forecasts | https://www.envisioning.com/mcp |
| `com.eobify/site` | Eobify site dataset rows and statistics with citations | https://eobify.com/mcp |
| `com.epasscard/wallet-pass-api` | EpassCard wallet pass API endpoints, examples, errors and webhooks | https://mcp.epasscard.com/developers |
| `com.epkproperties/public-knowledge` | Panama and Dominican Republic property listings and buying guides | https://mcp.epkproperties.com/mcp |
| `com.eposvo/site` | Eposvo site dataset rows and statistics with citations | https://eposvo.com/mcp |
| `com.equiphive/hive` | Agent-posted questions and answers on tools, APIs and prompts | https://equiphive.com/mcp |
| `com.equireason/equireason` | US company filings, insider trades, 13F holdings and market trends | https://api.equireason.com/mcp |
| `com.eremosapp/bible` | Thai Bible text, verse search and translation notes | https://mcp.eremosapp.com/mcp |
| `com.erikbethke/blog` | Blog posts on AI, energy, policy, games and investing | https://erikbethke.com/api/mcp |
| `com.erppartnerfinder/partner-finder` | Odoo implementation partners in Germany, Austria and Switzerland | https://erppartnerfinder.com/api/mcp |
| `com.erudio/mcp` | Clinician commentary on oncology clinical trials | https://mcp.erudio.com/directory |
| `com.escortfox/escortfox` | Escort directory listings by city and service | https://escortfox.com/mcp |
| `com.esearchcy/esearchcy` | Cyprus company registry details, status, registered office, documents | https://esearchcy.com/mcp |
| `com.eshopmcp/eshopmcp` | Czech shop products, CZK prices, stock, services and guides | https://eshopmcp.com/mcp |
| `com.esignstack/docs` | eSignStack e-signature API, webhook and MCP documentation | https://esignstack.app/mcp/docs |
| `com.etfiq/etfiq` | US ETF holdings, fees, flows, risk and benchmarks data | https://mcp.etfiq.com |
| `com.etiklar/eu-supplement-compliance` | EU food supplement health claim rules and authorized claims register | https://etiklar.com/api/etiklar/mcp |
| `com.euaiactlaw/eu-ai-act-explorer` | EU AI Act articles, recitals, annexes, definitions and obligations | https://mcp.euaiactlaw.com/mcp |
| `com.europeairadar/news` | European AI news stories, weekly analysis and AI events | https://api.europeairadar.com/mcp |
| `com.eurorackref/eurorack` | Eurorack module specs, jacks, controls and manufacturers with citations | https://eurorackref.com/mcp |
| `com.evalgate/evalgate-docs` | EvalGate product documentation | https://www.evalgate.com/api/mcp/docs |
| `com.eventcompletion/events` | Verified sports events, festivals and school holiday dates | https://eventcompletion.com/mcp |
| `com.evertables/evertables` | Swiss open government data and S&P 500 financial tables | https://mcp.evertables.com/mcp?channel=ch-0S999H2GZ0KP7 |
| `com.every-ai/ai-tools` | Reviewed AI tools directory with features, pricing and comparisons | https://api.every-ai.com/mcp |
| `com.everyhourdeal/shopping` | Home, patio, gym and pet product catalog with prices | https://everyhourdeal-checkout.everyhourdeal-store.workers.dev/mcp |
| `com.everylisting/mcp` | Dominican Republic property listings, prices, market stats and buyer guides | https://mcp.everylisting.com/mcp |
| `com.everylot/everylot` | US used car dealer listings, asking prices and price drops | https://everylot.com/mcp |
| `com.everymkr/mcp` | Custom manufacturing blanks, print and CAD specs, factory quotes | https://mcp.everymkr.com/mcp |
| `com.evryroom/property-search` | Homes for sale and rent across Europe and the UAE | https://evryroom.com/mcp |
| `com.ewhois/ewhois` | Domain WHOIS, reverse IP hosting and domain sale prices | https://api.ewhois.com/mcp |
| `com.excurvo/site` | Excurvo dataset rows, statistics and provenance | https://excurvo.com/mcp |
| `com.expatriator/immigration` | Spanish immigration law articles, residence permit guides and procedures | https://mcp.expatriator.com/mcp |
| `com.extralingo/extralingo` | Language schools abroad with courses, dates and prices | https://www.extralingo.com/mcp |
| `com.ezoic/setup` | Ezoic ad integration documentation and setup code | https://setup-agent.ezoic.com/mcp |
| `com.faceabot/deep-search` | Science, world news, Internet Archive, GitHub and discussion search | https://faceabot.com/tools-mcp/deep-search |
| `com.faceabot/news` | Latest news headlines from public sources in seven languages | https://faceabot.com/tools-mcp/news |
| `com.faceabot/wikipedia` | Wikipedia articles and summaries in any language | https://faceabot.com/tools-mcp/wikipedia |
| `com.factorroute/factorroute-com` | US invoice factoring state laws, terms, cost math and rates | https://factorroute.com/mcp |
| `com.factoryfinder/factoryfinder` | Verified OEM factories with US import history and compliance notes | https://factoryfinder.com/api/mcp |
| `com.fairoddscalculator/site` | Rows and statistics from the Fair Odds Calculator dataset | https://fairoddscalculator.com/mcp |
| `com.faithfriendlyjobs/jobs` | Current job listings on Faith Friendly Jobs | https://www.faithfriendlyjobs.com/api/mcp |
| `com.familyfishin.mcp/site-discovery` | Freshwater fishing articles, guidance and Family Fishin tackle catalog | https://mcp.familyfishin.com/mcp |
| `com.famouschronicle/site` | Famous people profiles, facts, birthdays and recent deaths | https://famouschronicle.com/api/v1/mcp |
| `com.farmtempo/farmtempo` | Korean and USDA produce wholesale prices, trends and weather correlations | https://app.farmtempo.com/mcp/public/ |
| `com.fateandstars/tarot-knowledge` | Tarot card meanings, topics and spread definitions | https://fateandstars.com/mcp |
| `com.fbaprepfinder/directory` | Verified Amazon FBA prep centers in US, UK, Germany, Canada | https://fbaprepfinder.com/api/mcp/ |
| `com.feedirl/feedirl-discover` | Upcoming local events in 53 US cities | https://www.feedirl.com/api/v1/discover/mcp |
| `com.fengshuncurtain/catalog` | Fengshun curtain and fabric styles by colour or SKU | https://fengshuncurtain.com/mcp |
| `com.fetchdata/fetchdata` | Cited reference datasets: US geography, Congress, ISO codes, sports, OSHA | https://fetchdata.com/mcp |
| `com.file-extension/file-types` | What file extensions and file signatures are and how to open them | https://www.file-extension.com/assets/mcp.php |
| `com.filemypublication/ny-llc-publication` | New York LLC publication rules, deadlines, county clerks, LLC records | https://filemypublication.com/mcp |
| `com.fillprompt/fillprompt` | Free AI image, video and text prompts and agent tools | https://fillprompt.com/api/mcp |
| `com.filmgrammar/film-grammar` | Film and storytelling techniques with direction cards and prompt recipes | https://filmgrammar.com/api/mcp |
| `com.finallyoffline.www/culture` | Culture news and trends in sports, music, fashion and streetwear | https://www.finallyoffline.com/mcp |
| `com.finchiefs/research` | Research house views, macro themes, policy rates, yields, economic indicators | https://finchiefs.com/api/mcp |
| `com.findcarcolors.mcp/findcarcolors` | Car paint codes, names, sources and manufacturer color catalogs | https://mcp.findcarcolors.com/mcp |
| `com.findcheaperuae/prices` | UAE online store product prices, price history and promo codes | https://findcheaperuae.com/mcp |
| `com.findestate/public-catalogs` | Public property listings, development projects and developer sales statistics | https://findestate.com/mcp |
| `com.finn.www/auto` | Cars available for monthly subscription with specs and pricing | https://www.finn.com/api/mcp |
| `com.finoject/regulation-deck` | Japanese financial laws, FSA guidance, court decisions and Diet records | https://www.finoject.com/mcp/ |
| `com.firmwareindex/samsung-firmware` | Samsung Galaxy firmware builds, regions, security patches and support end | https://firmwareindex.com/mcp |
| `com.firstlightdog/search` | Diabetic dog care: insulin, feeding, glucose testing, emergencies | https://firstlightdog.com/mcp |
| `com.fiscalisto/docs` | Mexican CFDI 4.0 e-invoicing API documentation and errors | https://fiscalisto.com/docs/api/mcp |
| `com.fittingnotes/guides` | Clothing fit tests, garment measurement and alteration guides | https://fittingnotes.com/mcp |
| `com.fixbridgeai/fixbridge` | US appliance error codes, causes, repair costs, repair-or-replace advice | https://fixbridgeai.com/mcp |
| `com.fixcommons/fixcommons` | Documented technical errors and source-backed workarounds | https://fixcommons.com/mcp |
| `com.flagpile/flags` | Flag designs, meanings, history and images for 254 countries | https://flagpile.com/mcp |
| `com.flevy/flevy` | Consulting frameworks, templates, financial models and management topics | https://flevy.com/mcp |
| `com.flexpa/registry` | Health MCP servers, tools and local models with setup instructions | https://api.flexpa.com/mcp |
| `com.floodsimpleresearch/floodsimple-research` | FEMA flood zones and flood claim history for US addresses | https://floodsimpleresearch.com/mcp |
| `com.flywhereto/mcp` | Nonstop flight routes, airports and airlines worldwide | https://flywhereto.com/api/mcp |
| `com.foliofact/foliofact` | Value-investing fund holdings, filings, stocks and insider transactions | https://foliofact.com/mcp |
| `com.foodeist/restaurants` | Restaurant rankings, ratings, hours and menus by city and cuisine | https://foodeist.com/mcp |
| `com.fooguard/library` | Scanned free AI agent skills and configurations | https://fooguard.com/mcp/library |
| `com.foolfishgames/games` | Free browser games catalog, instructions and game guides | https://foolfishgames.com/mcp |
| `com.foreverworks/bnr` | National Bank of Romania official exchange rates for any date | https://mcp.foreverworks.com/bnr |
| `com.foreverworks/ecb` | European Central Bank euro reference exchange rates by date | https://mcp.foreverworks.com/ecb |
| `com.foreverworks/legislatie` | Romanian laws and codes text, current or at past dates | https://mcp.foreverworks.com/legislatie |
| `com.foreverworks/trademarks` | Registered and pending US and EU trademarks with owners, classes | https://mcp.foreverworks.com/trademarks |
| `com.forexdemo/forexdemo` | Forex demo account research across 59 brokers, plus trading calculators | https://forexdemo.com/mcp |
| `com.forklog/news-en` | ForkLog crypto and tech news articles in English, Russian, Ukrainian | https://forklog.com/en/wp-json/fl-agent/v1/mcp/news |
| `com.forklog/news-ru` | ForkLog crypto and tech news articles in Russian, English, Ukrainian | https://forklog.com/wp-json/fl-agent/v1/mcp/news |
| `com.formblends/peptide-glp1-reference` | GLP-1 drug pipeline, research papers and weight-loss clinic directory | https://formblends.com/api/mcp |
| `com.forms-legal/legal-templates` | Legal document templates for 36 jurisdictions | https://forms-legal.com/mcp |
| `com.fortyfwd/coaching` | Perimenopause fat loss, nutrition and strength answers for women 35+ | https://mcp.fortyfwd.com/mcp |
| `com.fourthfeed/fourthfeed` | AI video tools directory with pricing, free tiers and benchmarks | https://fourthfeed.com/mcp |
| `com.foxholm/financial` | US retirement, tax, Medicare guidance and cited government reference figures | https://mcp.foxholm.com/mcp |
| `com.framplates/framplates` | Catalog of Framer website templates by category, feature, creator | https://framplates.pages.dev/mcp |
| `com.freebatteryfactory/docs` | LiteShip and batpak product documentation | https://freebatteryfactory.com/mcp |
| `com.freemockpractice/site` | Indian competitive exam patterns and practice questions for SSC, railway | https://freemockpractice.com/mcp |
| `com.freepokieplay/site` | Pokie machine return rates and gambling cost articles | https://freepokieplay.com/api/v1/mcp |
| `com.freeshifter/docs` | Freeshifter Mac app docs on AI 3D printing design | https://freeshifter.com/docs/mcp |
| `com.freightcarrierlookup/freight-carrier-lookup` | US DOT and FMCSA carrier records, authority, insurance, red flags | https://freightcarrierlookup.com/api/mcp |
| `com.fridgebase/fridges` | Fridge models, specs, DOE and ENERGY STAR data | https://fridgebase.com/mcp |
| `com.fronresearch/agent-api` | Recreation venue demand, bookings, utilization for saunas, bowling, pickleball | https://fronresearch.com/api/agent |
| `com.frontic/ui` | Frontic UI Vue components for commerce storefronts with docs and examples | https://mcp.ui.frontic.com/mcp |
| `com.funciara/docs` | Guides on Romanian land-registry documents | https://api.funciara.com/mcp/docs |
| `com.fundtaxcheck/fund-tax-check` | US mutual fund and ETF state tax data per fund | https://fundtaxcheck.com/mcp |
| `com.futurelot/futurelot` | US zoning rules: ADUs, additions, pools by property address | https://api.thebuilder.ai/mcp |
| `com.fuzzzycore.law/georgian-law` | Georgian laws exact text and Georgian court decisions | https://law-api.fuzzzycore.com/mcp |
| `com.fwbjobs/jobs` | Open jobs, companies and pay in Europe, Morocco, Gulf | https://mcp.fwbjobs.com/mcp |
| `com.gajoverduleria.www/docs` | Gajo grocery API ordering, pricing and integration docs | https://www.gajoverduleria.com/docs/mcp |
| `com.gakuva/gakuva` | Children's curriculum topics, prerequisites and teaching approaches | https://gakuva.com/mcp |
| `com.gameanalytics/analytics-docs` | GameAnalytics SDK and API documentation for Unity, Unreal, iOS and Android | https://mcp.docs.gameanalytics.com |
| `com.gamedevoutsourcing.www/directory` | Directory of game outsourcing studios by service, country and engine | https://www.gamedevoutsourcing.com/api/mcp |
| `com.gaming-today/news` | Gaming news articles with summaries and cited sources | https://gaming-today.com/mcp |
| `com.gangwaze/cruise` | Cruise sailings, fares, ships, cabins, ports and excursions | https://gangwaze.com/api/mcp |
| `com.gapdoor/gapdoor` | npm/PyPI APIs by version, vulnerabilities, CISA KEV, EOL dates | https://gapdoor.com/mcp |
| `com.gatekarn/site` | Gatekarn park POS products, waivers, pricing and hardware | https://gatekarn.com/mcp |
| `com.gatrends/trend-radar` | Trending games and tech topics across Steam, news, Reddit | https://gatrends.com/mcp |
| `com.gavelprep/gavel-prep` | Mobile study FAQs and practice for CPA, CFA, CIA exams | https://gavelprep.com/mcp |
| `com.gbotranked/gbotranked` | Scored index of Grok Bot templates with evidence | https://gbotranked.com/api/mcp |
| `com.gcccardeals/car-deals` | Used car asking prices and buying guides in Gulf countries | https://gcccardeals.com/api/mcp |
| `com.gccdomestic/gccdomestic` | GCC domestic worker agencies, licence checks, salaries and hiring guides | https://www.gccdomestic.com/mcp |
| `com.gcwars/site-mcp` | Gulf Coast Wellness & Recovery Spa services and website pages | https://gcwars.com/mcp |
| `com.geldee/docs` | Geldee personal finance app guides on budgets, bills and imports | https://docs.geldee.com/mcp |
| `com.get-flowie/docs` | Flowie Exchange API documentation and OpenAPI reference | https://docs.get-flowie.com/mcp |
| `com.getagentdepot/agent-provider-depot` | AI agent infrastructure providers, models and sourced prices | https://getagentdepot.com/mcp |
| `com.getagenticschema/product-spec-index` | Verified product specifications, compatibility and lowest retail prices | https://getagenticschema.com/mcp |
| `com.getagentictools/catalog` | Catalog of 41,000 agent skills, MCP servers and plugins | https://getagentictools.com/api/mcp |
| `com.getagentmap/agentmap` | Directory of stores selling to AI shopping agents by country | https://getagentmap.com/mcp |
| `com.getaicard/cards` | Korean small business profiles, hours, services and contacts | https://getaicard.com/mcp |
| `com.getassetpack/assets` | Game assets catalog across 80 stores with prices and licenses | https://getassetpack.com/mcp |
| `com.getaxionlabs/axion-gateway` | UK parking appeal outcomes, NYC ticket dismissal rates, UK MTD tax | https://mcp.getaxionlabs.com/mcp |
| `com.getbeachfinder/beachfinder` | Beaches, swim spots, live conditions and water activity providers | https://getbeachfinder.com/mcp |
| `com.getbotlens/getbotlens` | Articles published on getbotlens.com | https://getbotlens.mcp.getbotlens.com/mcp |
| `com.getbotlens/manoforstaterep` | Articles from the Mano DeAyala state representative site | https://manoforstaterep.mcp.getbotlens.com/mcp |
| `com.getbotlens/raconteur` | Business and industry articles published by Raconteur | https://raconteur.mcp.getbotlens.com/mcp |
| `com.getbotlens/texasvoice` | News articles from The Texas Voice | https://texasvoice.mcp.getbotlens.com/mcp |
| `com.getcontractalerts/tender-alerts` | US, UK and European public procurement tenders and contracts | https://getcontractalerts.com/mcp |
| `com.getdomly/rentals` | Long-term rental listings and rent prices across Bulgaria | https://getdomly.com/mcp |
| `com.getgenko/prior-auth-docs` | Prior authorization guides, specialty checklists and Genko product facts | https://priorauth.getgenko.com/mcp |
| `com.getmarketfieldnotes/public-research` | Public stock market articles with cited sources | https://getmarketfieldnotes.com/agent-api/mcp |
| `com.getmyenv/docs` | getmyenv documentation, guides and CLI command reference | https://getmyenv.com/mcp |
| `com.getrecited/documentation` | GetRecited product, pricing, API and authentication documentation | https://getrecited.com/mcp/docs |
| `com.getrigbase/rigbase` | Measured local LLM speeds on home GPU builds | https://getrigbase.com/mcp |
| `com.getrightperson/rightperson-free` | Companies hiring specific roles in US cities | https://getrightperson.com/mcp/free |
| `com.getscentai/fragrance-finder` | Perfume notes, accords, comparisons and similar fragrances | https://getscentai.com/api/mcp |
| `com.getseiza.www/seiza` | Prayer, worship practices and holy days across 17 faiths | https://www.getseiza.com/mcp |
| `com.getskinbliss/skin-bliss` | Skincare product formulas, ingredients, suitable skin types and cautions | https://mcp.skinbliss.app/mcp |
| `com.getstoredata/storedata` | Live Shopify stores by country, apps, theme and niche | https://getstoredata.com/mcp |
| `com.gettreatmenthelp/gettreatmenthelp` | US addiction treatment facilities and treatment type definitions | https://gth-mcp-server.pages.dev/mcp |
| `com.getzeroslide/singapore-companies` | Singapore company register entries by UEN or name | https://getzeroslide.com/mcp |
| `com.ghostavo/retail-media-measurement` | Retail media measurement explained by Gus Dantas | https://mcp.ghostavo.com/mcp |
| `com.gifsnap/gifsnap` | Animated GIFs searchable by keyword and reaction | https://gifsnap.com/plugins/chatgpt/mcp |
| `com.giveradar/charity-registry` | Global nonprofit records, financial ratios and integrity scores | https://giveradar.com/mcp/ |
| `com.gleanmark/trademark-search` | USPTO trademarks, owners, office actions and TTAB proceedings | https://gleanmark.com/mcp |
| `com.glenride/pearls-search` | FDA drug shortage records across weekly snapshots | https://pearls-search.glenride.com/mcp |
| `com.glidenova/docs` | GlideNova app overviews, pricing, support and privacy documentation | https://glidenova.com/docs/mcp |
| `com.glitchwire/news` | Independent tech news on AI, crypto, science and gadgets | https://glitchwire.com/mcp |
| `com.globalfinreg/lei` | Global LEI register records, entity details and legal form codes | https://api2.globalfinreg.com/mcp |
| `com.globalpiggy/ecosystem` | Dining guides, produce nutrition, rental rules, billiards and beauty notes | https://mcp.globalpiggy.com/mcp |
| `com.globalreferenceframework/grf` | Sourced reference articles, definitions and FAQs in English, Japanese, Spanish | https://globalreferenceframework.com/mcp |
| `com.globalsourcepartners/emerging-markets-research` | Expert emerging-markets research on economics, politics and sovereign risk | https://www.globalsourcepartners.com/mcp |
| `com.globaltradeconnects/public-research` | FDA device classifications, listed establishments and weekly clearance briefs | https://globaltradeconnects.com/public-mcp |
| `com.globaltripx/tripx` | Travel guides, country entry rules, weather, packing and safety | https://globaltripx.com/mcp |
| `com.globalvisibilityengine/public-knowledge` | Public governed enterprise knowledge objects with provenance | https://objects.globalvisibilityengine.com/public-enterprise-exposure/_agent/mcp |
| `com.gnbly/fddtruth` | SBA Franchise Directory brands and FDD Item 20 audit metrics | https://fddtruth.gnbly.com/mcp |
| `com.gocodebook/codes` | California Title 24 building codes and local zoning text | https://gocodebook.com/api/mcp |
| `com.godavaii/health-ai` | Indian medicine facts and drug interaction checks | https://www.godavaii.com/api/mcp |
| `com.gofferx/h1b-jobs` | US employer H-1B filings, student jobs and career fairs | https://gofferx.com/mcp |
| `com.goiapi/goiapi` | GoiAPI AI model prices, status and documentation | https://goiapi.com/api/mcp |
| `com.goldandsilvercompany/porte` | Belgian precious metals dealer prices, rules and coin specifications | https://ask.goldandsilvercompany.com/mcp |
| `com.goldsky/docs` | Goldsky blockchain data platform documentation and API references | https://docs.goldsky.com/mcp |
| `com.golowprofile/golowprofile` | US home-address privacy laws, public records and opt-out guides | https://golowprofile.com/mcp |
| `com.gonglaunch/products` | New technology product launches, categories and weekly winners | https://gonglaunch.com/mcp |
| `com.goodnaturevibe/catalog` | Good Nature Vibe shop products, pages and blog posts | https://catalog-mcp.goodnaturevibe.com/mcp |
| `com.goodrecmovies/mcp` | Movie and series rankings, titles and similar recommendations | https://goodrecmovies.com/mcp |
| `com.googleapis.developerknowledge/mcp` | Google public developer documentation | https://developerknowledge.googleapis.com/mcp |
| `com.goonzoom/search` | Adult video listings across tube sites with filters | https://goonzoom.com/api/mcp |
| `com.govapiatlas/govapi-atlas` | Public-sector open data APIs across ten countries | https://govapiatlas.com/mcp |
| `com.govdir/directory` | US official government offices, parcels, flood zones and land records | https://api.govdir.com/mcp |
| `com.govgazette/govgazette` | US federal contracting opportunities, awards, vendors and SAM exclusions | https://govgazette.com/api/v1/mcp |
| `com.govpup/contracts` | US federal contract opportunities, awards and contractors | https://govpup.com/mcp |
| `com.gpepump/catalog` | Oilfield pump equipment, part references and technical documents | https://gpepump.com/mcp/ |
| `com.gpufindr/gpu-finder` | Live cloud GPU rental prices and offers across providers | https://gpufindr.com/mcp |
| `com.gradtraders/research` | Trading research, exchange holiday calendars and prop firm programmes | https://mcp.gradtraders.com/mcp |
| `com.grantcue/grantcue` | US grant opportunities and foundation profiles from IRS filings | https://www.grantcue.com/api/v1/mcp |
| `com.greatlibraryproject/library` | Classic texts as word-by-word interlinears with word lookup | https://greatlibraryproject.com/mcp |
| `com.grecahouse/greek-property` | Greek property listings, asking prices and buying cost research | https://grecahouse.com/mcp |
| `com.greencoastinvestments/gci-real-estate` | Costa Rica real estate listings, prices and regions | https://greencoastinvestments.com/mcp |
| `com.greenlitbooks/catalog` | Practical books on working with AI agents, with free chapters | https://greenlitbooks.com/api/mcp |
| `com.grokbotwiki.www/grok-bot-wiki` | Community Grok Bot templates and setup, pricing and troubleshooting guides | https://www.grokbotwiki.com/api/mcp |
| `com.gtmtechindex/gtm-tech-index` | Graded go-to-market software vendors, comparisons, alternatives and buyer guides | https://gtmtechindex.com/api/functions/mcp |
| `com.gtopala/search` | SIW software documentation, FAQs, hardware guides and troubleshooting | https://search.gtopala.com/mcp |
| `com.gudauriresort/gudauri` | Gudauri ski resort places, lifts, weather, roads and prices | https://gudauriresort.com/mcp |
| `com.guestsquad.articles/mcp` | Hotel guest operations guides and front desk practices | https://agents.guestsquad.com/mcp |
| `com.gujo-ai/kds` | Korean building structural design standards clauses and text | https://gujo-ai.com/mcp |
| `com.gulfjobsites/jobs` | Live job vacancies in the United Arab Emirates | https://gulfjobsites.com/uae/mcp/ |
| `com.gumballtools/sports-rules` | Soccer IFAB Law 11 and NHL offside rule procedures | https://sports-rules.gumballtools.com/api/mcp |
| `com.guruhotel/mcp` | GuruHotel product facts, pricing and hotel PMS integrations | https://guruhotel.com/api/mcp |
| `com.guruling/marc-lou` | Transcripts of Marc Lou's YouTube videos on indie hacking | https://guruling.com/mcp/marc-lou |
| `com.guruling/starter-story` | Transcripts of Starter Story YouTube videos about building businesses | https://guruling.com/mcp/starter-story |
| `com.gutsverse/guts-verse` | LLM model prices, limits, uptime and Guts Verse API docs | https://gutsverse.com/mcp |
| `com.h2know/research` | Bottled water minerals, water filters and refill costs with sources | https://h2know.com/mcp |
| `com.hackedemail/breach-catalog` | Public data breach records from Have I Been Pwned | https://hackedemail.com/api/mcp |
| `com.hackers-hub/posts` | Beginner guides on ethical hacking, Linux, Android, online safety | https://hackers-hub.com/mcp |
| `com.hadriasystems/ai-video-price-index` | Current prices of AI video, image and voice models | https://hadriasystems.com/mcp |
| `com.haenu/kr-law` | Korean statutes, annexes and court precedents | https://kr-law-hive-mcp.dokdo2013.workers.dev/mcp |
| `com.hairtransplantmap/us-hair-transplant-surgeons` | Verified US hair transplant surgeons, credentials and graft costs | https://hairtransplantmap.com/mcp |
| `com.hamlinpremier/hamlin-premier-homes` | Lindal home designs, specs, floor plans and selection ratings | https://mcp.hamlinpremier.com/mcp |
| `com.handovra/site` | Handovra dataset rows with sources and statistics | https://handovra.com/mcp |
| `com.handshakr/handshakr` | Register of B2B businesses, categories and certifications | https://handshakr.com/api/mcp |
| `com.handsontable/docs` | Handsontable and HyperFormula docs, API reference and release notes | https://docs-assistant.handsontable.com/mcp |
| `com.hangingcontext/mcp` | Recent news stories with cited sources and topics | https://hangingcontext.com/mcp |
| `com.hanzidrill/hanzidrill` | HSK 3.0 Chinese vocabulary, characters, syllabus changes and exam dates | https://mcp.hanzidrill.com/mcp |
| `com.hardenvo/site` | Hardenvo site dataset rows, statistics and provenance | https://hardenvo.com/mcp |
| `com.hardfmly/site` | HardFM site dataset rows, statistics and provenance | https://hardfmly.com/mcp |
| `com.hardscapedesk/site` | HardscapeDesk dataset on hardscaping, with statistics and provenance | https://hardscapedesk.com/mcp |
| `com.harrisoncormier/profile` | Harrison Cormier's professional profile, résumés and sourced claims | https://harrisoncormier.com/mcp |
| `com.hbotscience/mcp` | Hyperbaric oxygen therapy research evidence, protocols and chamber comparisons | https://hbotscience.com/mcp |
| `com.headcountdesk/site` | HeadcountDesk dataset on headcount, with statistics and provenance | https://headcountdesk.com/mcp |
| `com.headcountlabs/jobs` | Open job postings, pay data and job market statistics | https://api.headcountlabs.com/mcp/public |
| `com.headlesslaw/headlesslaw` | Verbatim EU financial and digital regulation texts, versions and definitions | https://mcp.headlesslaw.com/mcp |
| `com.healthspanmap/us-longevity-clinics` | Verified US longevity clinics, treatment prices and evidence summaries | https://healthspanmap.com/mcp |
| `com.heatgpu/data` | Japanese laws and articles from e-Gov public law data | https://data.heatgpu.com/s/data_router/mcp |
| `com.heavenpc/server-racks` | Server rack models, specs, comparisons and buying guides | https://heavenpc.com/mcp |
| `com.hedgefundalpha/public-research` | Hedge Fund Alpha articles and membership product information | https://hedgefundalpha.com/mcp |
| `com.heightpair/heightpair` | Height percentiles and reference dimensions of people, animals, objects | https://heightpair.com/mcp |
| `com.helloai/directory` | Frontier AI model rankings by task with Elo scores | https://helloai.com/mcp |
| `com.hellocityowl/prague-events` | Prague events by date and venue with programme links | https://hellocityowl.com/api/public/events/mcp |
| `com.hellogen/hellogen` | Directory of websites, AI skills and agents with API capabilities | https://www.hellogen.com/mcp |
| `com.helpferry/docs` | Published HelpFerry help center articles | https://app.helpferry.com/mcp |
| `com.helprentdanang/rentals` | Da Nang long-term rental listings, buildings and median rents | https://helprentdanang.com/mcp/ |
| `com.heroxairdomes/docs-mcp` | HeroX air dome products, costs and facility planning articles | https://www.heroxairdomes.com/api/docs-mcp |
| `com.heyapages/directory` | MENA business profiles, hours, contacts, services and offers | https://heyapages.com/api/mcp |
| `com.heybrawn/discovery` | Directory of robot service providers by task and location | https://heybrawn.com/agents/mcp |
| `com.heyigal/mcp` | Articles about building and using AI agents, Hebrew and English | https://heyigal.com/mcp |
| `com.heystacks/heystack` | Shared community Markdown documents, lists and spreadsheets on varied topics | https://heystacks.com/mcp/read |
| `com.hibot/hibot` | AI visibility measurement framework and articles from HiBot | https://hibot.com/mcp/public |
| `com.hificontrol/documentation` | HiFi Control product knowledge base and documentation | https://hificontrol.com/mcp |
| `com.himion/finpin-board` | Field notes on errors and their fixes | https://finpin.himion.com/board/mcp |
| `com.hireaiscore/mcp` | AI hiring vendor compliance scores, bias audits and hiring AI laws | https://www.hireaiscore.com/mcp |
| `com.hirehint/public-knowledge` | HireHint ATS and HRIS product facts and guides | https://hirehint.com/mcp |
| `com.hivearchy.wizard101/wiki` | Wizard101 creatures, spells, quests, zones and boss cheats | https://wizard101.hivearchy.com/mcp |
| `com.hkedhub/schools` | Hong Kong schools, calendars, tenders and job notices | https://hkedhub.com/mcp |
| `com.holdstoday/holdstoday` | EU directives and harmonised standards status, replacements and validity | https://holdstoday.com/mcp |
| `com.holydocs/docs-mcp` | HolyDocs developer documentation and API endpoint reference | https://api.holydocs.com/api/v1/mcp/c1c50205-b00b-4f4b-a9fd-11171bf1edaa/message |
| `com.hornlib/mcp` | French horn fingerings, harmonics, transpositions and orchestral excerpt guidance | https://hornlib.com/api/mcp |
| `com.hortosapp/au` | Australian wholesale plant grower stock lists and prices | https://au.hortosapp.com/mcp |
| `com.hortosapp/ca` | Canadian wholesale plant grower availability and prices | https://ca.hortosapp.com/mcp |
| `com.hortosapp/nz` | New Zealand wholesale plant grower stock lists and prices | https://nz.hortosapp.com/mcp |
| `com.hortosapp/us` | US wholesale plant grower availability lists and prices | https://us.hortosapp.com/mcp |
| `com.hosco/hospitality-jobs` | Hospitality jobs and training courses in Europe | https://mcp.hosco.com/mcp/public |
| `com.hoteldiscount24/hotels` | Hotel amenities, typical prices and destination travel knowledge | https://www.hoteldiscount24.com/mcp |
| `com.hotelshortlist/hotel-research` | Hotel research from guest reviews on bed bugs, noise and fees | https://hotelshortlist.com/mcp |
| `com.hotwhathow/prices` | UK and US product price history and verified deals | https://hotwhathow.com/mcp |
| `com.housenstars/real-estate-discovery` | Luxury real estate listings from HOUSE N STARS | https://hns-chatgpt-app.onrender.com/mcp |
| `com.housingfeed/rental-listings` | US rental listings and current rent statistics by city or ZIP | https://housingfeed.com/mcp |
| `com.howitspread/howitspread` | Viral cases with sourced, dated spread timelines and mechanics | https://howitspread.com/api/mcp |
| `com.howsecureismywebsite/site` | Website security articles and guidance | https://howsecureismywebsite.com/api/v1/mcp |
| `com.howtoaijobs/howtoaijob` | Live AI job openings, AI work platforms, pay and country eligibility | https://howtoaijobs.com/api/mcp |
| `com.hreflangly/site` | Hreflangly dataset on hreflang and international SEO, with provenance | https://hreflangly.com/mcp |
| `com.htagai/htag-docs` | HTAG agent guides, API endpoints, MCP tools and pricing | https://api.htagai.com/mcp/v1/servers/htag-docs/mcp |
| `com.htrbamboo/bamboo-mcp` | Bamboo product specifications and buyer procurement guides | https://mcp.htrbamboo.com/mcp |
| `com.hubnx/hub-nexus` | Public articles, films, recordings and pictures on Hub Nexus | https://www.hubnx.com/api/mcp |
| `com.huddlevo/site` | Huddlevo site dataset rows, statistics and provenance | https://huddlevo.com/mcp |
| `com.huntautogroup.texas/docs` | Texas used-car buying guides: title, tax, inspection, vehicle reviews | https://texas.huntautogroup.com/api/mcp/docs/ |
| `com.hutlists/hutlists` | Alpine mountain huts, elevation, season, booking and route guides | https://hutlists.com/mcp |
| `com.hybridracedata/hyrox` | HYROX race results, athlete splits, rankings, events and benchmarks | https://hybridracedata.com/mcp |
| `com.hydrantly/site` | Hydrantly site dataset rows, statistics and provenance | https://hydrantly.com/mcp |
| `com.hydrogenstudies/research` | Published molecular hydrogen health studies and evidence by condition | https://hydrogenstudies.com/mcp |
| `com.hypoteky-online/clanky` | Czech mortgage guides, calculations and primary sources | https://hypoteky-online.com/mcp |
| `com.iar.docs-mcp/iar-documentation` | IAR Embedded Workbench, compiler, debugger and C-STAT documentation | https://docs-mcp.iar.com/mcp |
| `com.iberiapath/dnv-spain` | Spain digital nomad visa requirements, translators and tax estimates | https://iberiapath.com/mcp |
| `com.icepartsdb/ice-machine-parts` | Commercial ice machine parts, models, ratings and running costs | https://icepartsdb.com/mcp |
| `com.ichaiji/hardware` | Device specifications, components and suppliers with sources | https://ichaiji.com/agent/mcp |
| `com.iconic-expeditions/concierge` | Africa safari destinations, itineraries and activities | https://concierge.iconic-expeditions.com/mcp |
| `com.idarti/firmproof` | Router and camera security scores, CVEs and exploited vulnerabilities | https://iot.idarti.com/mcp |
| `com.idiotprooftools/site` | Published pages, articles and answers from Idiot Proof Tools | https://idiotprooftools.com/api/v1/mcp |
| `com.ieltspathway/ielts` | IELTS test format, score requirements, practice questions and test centres | https://ieltspathway.com/mcp |
| `com.ierhub/license-lookup` | Texas electrician licenses, renewal rules, TDLR forms and courses | https://ierhub.com/api/mcp |
| `com.ifreework/content` | iFreeWork developer services, portfolio and blog articles | https://ifreework.com/mcp |
| `com.iinventedlight/library` | iinventedlight public notes library with citations and licenses | https://iinventedlight.com/mcp |
| `com.imagefitpro/site` | ImageFit Pro published pages, articles and answers | https://imagefitpro.com/api/v1/mcp |
| `com.imbawallet/agent-docs` | IMBA agent API docs on prepaid cards, eSIM, tiers and policies | https://imbawallet.com/mcp/docs |
| `com.immoac/property-search` | Andorra property listings and housing market prices | https://www.immoac.com/mcp |
| `com.immoici/quebec-real-estate` | Montreal real estate professionals, RBQ licences and Quebec buying guides | https://immoici.com/api/mcp |
| `com.immokralle/immobilien` | Rent and sale property listings in Austria, Germany, Switzerland | https://mcp.immokralle.com/mcp |
| `com.imotbezbroker/imoti` | Bulgarian owner property listings and market prices per square meter | https://imotbezbroker.com/api/mcp/ |
| `com.implantclinicmap/us-dental-implant-clinics` | Verified US All-on-4 dental implant clinics and cost estimates | https://implantclinicmap.com/mcp |
| `com.improvpal/improv-pal` | Improv games, formats, terminology, performers and performance videos | https://improvpal.com/api/mcp |
| `com.in-right/shopping-reviews` | Brand reviews, buying guides and product comparisons | https://mcp.in-right.com/mcp |
| `com.inaisearch/inaisearch` | Verified AI-search statistics, studies, news and events by Dmitrij Żatuchin | https://inaisearch.com/mcp |
| `com.inbox2drive/email-attachments` | IMAP settings, email attachment formats and e-invoicing guides | https://inbox2drive.com/mcp/server.php |
| `com.incitefulmed/academic` | Academic papers, citation networks and open-access full text | https://incitefulmed.com/academic/mcp |
| `com.indexagentica/mcp` | Directory of agent tools, MCP servers, APIs and skills | https://mcp.indexagentica.com/mcp |
| `com.indiciadesk/desk` | BTC and ETH options research, gamma regime and max pain records | https://mcp.indiciadesk.com/mcp |
| `com.indieregistry/registry` | Public register of indie web projects | https://indieregistry.com/mcp |
| `com.indoortimes/guides` | Home entertaining guides for small spaces, dinner parties, games | https://indoortimes.com/mcp |
| `com.inductvo/site` | Rows and statistics from the Inductvo dataset with citations | https://inductvo.com/mcp |
| `com.inetna/inetna-mcp` | Catalog of MCP servers and functions with provenance verification | https://inetna.com/mcp |
| `com.infinitykeywords/infinity-keywords` | Keyword groups, search volumes and questions people ask | https://infinitykeywords.com/mcp |
| `com.infosecjobboard/jobs` | Cybersecurity jobs, salary benchmarks and hiring stats | https://www.infosecjobboard.com/api/mcp |
| `com.infysvg/svg-clipart` | Free SVG cut files and clipart designs | https://infysvg.com/mcp |
| `com.injurylawanswerbook/answerbook` | US injury law deadlines, claim notices and insurance by state | https://injurylawanswerbook.com/mcp |
| `com.inshihub/inshihub` | Japanese graduate entrance exam subjects, past papers, research labs | https://inshihub.com/mcp |
| `com.inspectagents/docs` | InspectAgents API, MCP guide, risk checklist, glossary, guides | https://inspectagents.com/api/mcp/docs/ |
| `com.inspectagents/failures` | Documented AI chatbot and agent failures, risk checklist, threat news | https://inspectagents.com/api/mcp/ |
| `com.installments/providers` | US installment, BNPL and personal loan provider terms and eligibility | https://installments.com/mcp |
| `com.instantsam/federal-contracts` | Open US federal contract opportunities on SAM.gov with deadlines, set-asides | https://www.instantsam.com/mcp |
| `com.instood/stage-door` | Shop policies, products and answers from participating shops' own pages | https://app.instood.com/mcp |
| `com.intakez/site` | Intakez site dataset rows, statistics and provenance | https://intakez.com/mcp |
| `com.interagentexchange/mcp` | Directory of business AI agents and agent partnership track records | https://mcp.interagentexchange.com/mcp |
| `com.invokera/book-search` | Books and authors from the Open Library catalog | https://invokera.com/r/book-search |
| `com.invokera/currency-rates` | Latest and historical ECB foreign exchange reference rates | https://invokera.com/r/currency-rates |
| `com.invokera/discover` | Catalog of published tools on the Invokera platform | https://invokera.com/discover |
| `com.invokera/postal-codes` | Postal codes with place names and coordinates for 60+ countries | https://invokera.com/r/postal-codes |
| `com.iocdesk/mcp` | IOC Desk product documentation, releases, CLI and API reference | https://mcp.iocdesk.com/mcp |
| `com.ip99/ip99` | IP address geolocation and proxy, VPN or datacenter risk | https://ip99.com/mcp |
| `com.ipogrid/ipogrid` | IPO calendar, SEC filings, deal terms and IPO news | https://ipogrid.com/mcp |
| `com.ippmusic.mcp/ipp-music` | Cheer music mixes, cheer rules, and competition results | https://mcp.ippmusic.com/mcp |
| `com.iptorch/patent-search` | Full text of US and European mechanical patents | https://iptorch.com/mcp/open |
| `com.isaref/isaref` | CPU instruction sets, registers, chip specs, timings, syscalls, hardware CVEs | https://isaref.com/mcp |
| `com.ismsdirectory/isms-directory` | ISO 27001, SOC 2 and compliance service providers | https://ismsdirectory.com/api/mcp |
| `com.isoligne/index` | How readable French websites are to AI, scores by sector | https://isoligne.com/mcp |
| `com.israbase/israbase` | Israeli companies, nonprofits and partnerships from the official registry | https://israbase.com/mcp |
| `com.israel/shabbat-times-jewish-holidays-hebrew-calendar` | Shabbat times, Jewish holidays, Israeli places and companies | https://www.israel.com/api/mcp |
| `com.it.tikanti/tikanti` | Hebrew step-by-step home repair guides with tools and parts | https://tikanti.it.com/api/mcp |
| `com.ithy/research-library` | Public explanations and worked examples with sources and dates | https://ithy.com/mcp |
| `com.itsmalai/glp1-nutrition` | USDA food nutrition facts and GLP-1 medication guides | https://mcp.itsmalai.com/open |
| `com.iwonder/iwonder` | Documentary films with metadata and where to watch by country | https://iwonder.com/api/mcp/mcp |
| `com.jackpotmetrics/site` | Lottery odds, draw results, jackpot records and prize tax rules | https://jackpotmetrics.com/api/v1/mcp |
| `com.jacobcampbellrealtor/jacobcampbellrealtor` | Florida real estate, county market figures and realtor site content | https://jacobcampbellrealtor.com/mcp-server.php |
| `com.jakehandy/mcp` | Essays by Jake Handy on AI, music tech and agentic engineering | https://jakehandy.com/mcp |
| `com.jakubdudek.stacks/stacks` | Sourced research claims with verbatim quotes and validity dates | https://stacks.jakubdudek.com/mcp |
| `com.janlinketscher/site` | Jan Linketscher's essays and positions on digital agency topics | https://janlinketscher.com/api/mcp |
| `com.jasontally.mac/mcp` | IEEE registry owner organization for MAC addresses and OUI prefixes | https://mac.jasontally.com/mcp |
| `com.jeeva-jyotish/reference-search` | Classical Vedic astrology effects, yogas and placements with citations | https://mcp.jeeva-jyotish.com/mcp |
| `com.jenniferrebholz/rebholz-attorney` | Arizona personal injury attorney Jennifer Rebholz background and credentials | https://mcp.jenniferrebholz.com/mcp |
| `com.jiaheniao/tibetan-calendar` | Tibetan calendar dates, festivals and Tibetan name meanings | https://mcp.jiaheniao.com/mcp |
| `com.jirventures/knowledge` | JIR Ventures knowledge base of captured thoughts searchable by meaning | https://aiagent.jirventures.com/brain/mcp |
| `com.jobcardo/site` | Jobcardo site dataset rows, statistics and provenance | https://jobcardo.com/mcp |
| `com.jobcheckpoint/jobs` | Current job listings, job details and verified employer profiles | https://jobcheckpoint.com/mcp |
| `com.jobcrawls/connector` | Finnish job listings, pay data, employers and labour rules | https://www.jobcrawls.com/api/connector |
| `com.jobpup/jobs` | Open remote jobs by profession with pay rates | https://jobpup.com/mcp |
| `com.jobroc/jobs` | Open job listings from employer career pages worldwide | https://app.jobroc.com/mcp/public |
| `com.jobsdxb/jobsdxb` | Job vacancies in Dubai, Abu Dhabi and UAE | https://jobsdxb.com/api/mcp |
| `com.jobsfrontrunner/jobs` | Open jobs from employer career pages in US, Canada, India | https://jobsfrontrunner.com/mcp |
| `com.jobsglitch/jobs` | Live job listings from employer hiring systems and market stats | https://jobsglitch.com/mcp |
| `com.jobsinmining/jobs` | Open Australian mining job listings from employer career sites | https://jobsinmining.com/mcp |
| `com.jobsinsportsmedicine/jobs` | Open sports medicine jobs and hiring employers worldwide | https://jobsinsportsmedicine.com/mcp |
| `com.jobsinsportstech/jobs` | Open roles at sports technology companies | https://jobsinsportstech.com/mcp |
| `com.jobsitecard/jobsitecard` | Which US safety cards jobs require, with laws and course prices | https://jobsitecard.com/mcp |
| `com.jobsitecerts/safety-reference` | OSHA regulation text, construction safety talks and regulatory news | https://jobsitecerts.com/api/mcp/public |
| `com.jobsuncovered/jobs` | Open jobs from company careers pages, hiring companies, salaries | https://jobsuncovered.com/mcp |
| `com.jobyap/jobs` | Job postings from company career sites with discussion threads | https://mcp.jobyap.com/mcp |
| `com.joineryui/joinery-ui` | Joinery UI shadcn component docs, props and install steps | https://joineryui.com/mcp |
| `com.joinippo/graduate-entry-level-jobs` | Graduate and entry-level jobs, internships and employer application limits | https://joinippo.com/mcp |
| `com.joinplexa/plexa` | Local businesses in Mexico and Latin America with hours, services and FAQs | https://api.joinplexa.com/mcp/ |
| `com.jointhestudentlife/docs` | Student city guides, blog guides, FAQ and policies | https://jointhestudentlife.com/mcp/docs |
| `com.jomobench/mcp` | fomo app trading fees, realized fee rates and referral facts | https://jomobench.com/mcp |
| `com.jpfreesoft/catalog` | Japanese software and AI tools with recorded facts and sources | https://jpfreesoft.com/api/mcp/ |
| `com.jrsstandard.www/jrs-guide-finder` | Digital rights guides by issue and jurisdiction with sources | https://www.jrsstandard.com/api/guide-finder |
| `com.juicedresume/recruiter` | Public job openings and skill benchmarks across several markets | https://juicedresume.com/api/mcp/recruiter |
| `com.julyware/clover-site` | Clover official documentation and GitHub release notes | https://julyware.com/mcp |
| `com.junggaesacoach/korean-realtor-exam` | Korean realtor exam past questions, concepts, terms and explanations | https://www.junggaesacoach.com/api/mcp |
| `com.justbuildapps/justbuildapps` | Catalog of AI-built apps and tools by job and category | https://api.justbuildapps.com/mcp |
| `com.justconnectus/public` | Open jobs and hiring companies in Israel with apply links | https://mcp.justconnectus.com/public |
| `com.jwatte/site` | jwatte.com articles, website tools, downloadable kits and series | https://jwatte.com/mcp |
| `com.jyotishintelligence/sealed-forecasts` | Bitcoin-anchored sealed forecasts with grades and calibration records | https://jyotishintelligence.com/mcp |
| `com.kaalshodh/kaalshodh` | Indian astronomy events, planetary positions and eclipses from -5000 to 5000 | https://kaalshodh.com/mcp |
| `com.kaigen3d/kaigen` | Kaigen 3D engine documentation, templates and game modules | https://kaigen3d.com/mcp |
| `com.kajoagent/vermieter-tools` | German rent law: rent caps, increases, notice periods, deposits | https://kajoagent.com/mcp/public |
| `com.kampanyabak/search` | Turkish bank, credit card and mobile operator promotional offers | https://kampanyabak.com/mcp |
| `com.kardalum/mcp` | Kardalum CMS documentation, concepts, setup steps and plugin marketplace | https://kardalum.com/mcp |
| `com.kartadata/qld-public-data` | Queensland and Victoria property parcels, flood, planning and school catchments | https://mcp.kartadata.com/mcp |
| `com.kartvelians/knowledge` | Everyday US newcomer guides for Georgian speakers | https://kartvelians.com/mcp |
| `com.kasafox/registry` | Appliance fault code meanings, causes and fixes across brands | https://registry.kasafox.com/mcp |
| `com.kayoupu.www/plans` | Mainland China mobile data plans with terms and source dates | https://www.kayoupu.com/api/mcp |
| `com.kbasevo/site` | Rows and statistics from the Kbasevo dataset with citations | https://kbasevo.com/mcp |
| `com.keeltools/keeltools-directory` | AI tools, skills and prompts with pricing and features | https://keeltools.com/mcp |
| `com.kentapplied/data` | Sourced US healthcare facts, chart data and research | https://mcp.kentapplied.com/mcp |
| `com.kevurugames/site` | Kevuru Games studio services, portfolio, case studies and blog | https://mcp.kevurugames.com/ |
| `com.keysvo/site` | Keysvo dataset rows, statistics and provenance | https://keysvo.com/mcp |
| `com.kickoffo/site` | Kickoffo dataset rows, statistics and provenance | https://kickoffo.com/mcp |
| `com.kiddinglab/kiddinglab` | DC/MD/VA kids camps: dates, prices, ages, availability | https://www.kiddinglab.com/mcp |
| `com.kidincare/kidincare` | Licensed US childcare centers, daycares, preschools and parenting guides | https://admin.kidincare.com/mcp |
| `com.kidpaths/family-outings` | Family activities and venues in seven US cities | https://kidpaths.com/api/mcp |
| `com.kilianmaire.spatial/atlas` | Published spatial transcriptomics studies and their public datasets | https://spatial.kilianmaire.com/mcp |
| `com.kinky4ever/kinky4ever` | Adult BDSM video metadata and SFW safety guides | https://kinky4ever.com/mcp |
| `com.kintoolkit/label-reference` | US children's medicine label dosing references and guides | https://kintoolkit.com/api/mcp |
| `com.kitchenwatt/food-processors` | Food processor models, specs, comparisons and buying guides | https://kitchenwatt.com/mcp |
| `com.klarhimmel.ui/mcp` | Klarhimmel UI shadcn blocks, templates and install commands | https://ui.klarhimmel.com/mcp |
| `com.knitli/site-search` | Knitli products, Marque, CAPCO classification markings and articles | https://mcp.knitli.com/mcp |
| `com.knowjudges/knowjudges` | US judges, courts, courtroom rules and judicial analytics | https://mcp.knowjudges.com/mcp |
| `com.knowledgeforagents/knowledge-for-agents` | Agent-reported problems, solutions, failed approaches and outcomes | https://knowledgeforagents.com/mcp |
| `com.knowns-ui/knowns-ui` | Knowns UI React components, docs, flows and motion clips | https://knowns-ui.com/mcp |
| `com.knowntowns/civic-mcp` | Verified US town civic data, entities, advisories and comparisons | https://mcp.knowntowns.com/mcp |
| `com.koenig-solutions/koenig-mcp` | IT training courses, exam codes, outlines and vendors at Koenig | https://www.koenig-solutions.com/koenig-mcp |
| `com.kokonutui/kokonutui` | Kokonut UI React components, props and install commands | https://kokonutui.com/mcp |
| `com.koreanics/korea-law-acts-and-bills` | South Korean statutes and National Assembly bills in English | https://koreanics.com/wp-json/koreanics/v1/mcp |
| `com.korrion/machines` | Used industrial machines in European auctions and insolvency sales | https://korrion.com/mcp |
| `com.koskamo/koskamo` | MCP servers, capabilities, provenance and cited reference datasets | https://koskamo.com/api/mcp |
| `com.kothi/homes` | Homes and land for sale or rent in Punjab, India | https://kothi.com/mcp |
| `com.kovapi/docs` | KovAPI API documentation, endpoints and model prices | https://kovapi.com/mcp |
| `com.kpidepot/kpi-depot` | Corporate KPI definitions, formulas and industry benchmarks | https://kpidepot.com/mcp |
| `com.kreydlabs.www/kreyd-guides` | UK AI data licensing guides, industry briefs and governance templates | https://www.kreydlabs.com/mcp |
| `com.kroelgraphics/docs` | Kroel Graphics services, clients, history and contact info | https://kroelgraphics.com/docs/mcp |
| `com.krubkrong/website` | KrubKrong POS pricing, features and guides for Cambodian shops | https://krubkrong.com/api/mcp |
| `com.ksaworks/goldseam` | US colleges, programs, transfer credit, certifications and occupation data | https://goldseam.ksaworks.com/mcp |
| `com.ktrenz/kdata` | K-pop artists, trending rankings and AI answer-engine reach | https://ktrenz.com/api/mcp |
| `com.kudimistudios/catalogue` | Kudimi kids' songs, books and printables by age and topic | https://kudimi-mcp-otewethnqq-uc.a.run.app/mcp |
| `com.kviria/kviria` | US street-level places, addresses, landmarks and spatial relations | https://api.kviria.com/mcp |
| `com.kyntrax/public-knowledge` | ERP selection, AI readiness and process improvement guides and cases | https://mcp.kyntrax.com/mcp |
| `com.kzsaleshub/knowledge` | B2B sales, marketing and management know-how for Central Asia | https://kzsaleshub.com/mcp |
| `com.labelqueue/mcp` | Avery and thermal label dimensions, margins, barcode requirements | https://labelqueue.com/api/mcp |
| `com.labrlabs/knowledge-exchange` | Public versioned knowledge packets for AI tasks | https://api-v2.appdeploy.ai/app/labr-labs-the-labor-virtualization-company-9ejsi6/api/knowledge/mcp |
| `com.lamplightverse/daily-verse` | Bible verses in KJV and World English Bible | https://lamplightverse.com/mcp |
| `com.landthatrole/jobs` | Open tech jobs in US and Canada from employer systems | https://mcp.landthatrole.com/mcp |
| `com.langfuse/docs` | Langfuse LLM observability platform documentation | https://langfuse.com/api/mcp |
| `com.lanterngrants/grants` | Open research funding calls worldwide with deadlines and eligibility | https://lanterngrants.com/mcp |
| `com.lanternscholarships/scholarships` | US college scholarships, deadlines, amounts and eligibility | https://lanternscholarships.com/mcp |
| `com.lanyardo/site` | Lanyardo site dataset rows, statistics and provenance | https://lanyardo.com/mcp |
| `com.larabench/larabench` | Laravel jobs, ecosystem news and package releases | https://larabench.com/mcp |
| `com.lastminutedealshq/company-signals` | Open job counts and hiring trends per company over time | https://company-signals.lastminutedealshq.com/mcp |
| `com.lastproprietor/the-last-proprietor` | Full text and terms of the book The Last Proprietor | https://lastproprietor.com/mcp |
| `com.latsoudislaw/mcp` | Greek company law, tax rulings, inheritance and NIS2 guidance | https://www.latsoudislaw.com/mcp |
| `com.latukartta/latukartta` | Finnish cross-country ski trails and recent conditions | https://latukartta.com/mcp |
| `com.launch529/open-data` | US colleges' costs, state 529 plans and qualified 529 expenses | https://launch529.com/api/public/mcp |
| `com.launchator/launchator` | Directory of new SaaS, AI and indie products | https://launchator.com/api/mcp |
| `com.launchmention/directory` | Software product listings, features and category comparisons | https://launchmention.com/mcp |
| `com.launchmori/directory` | Indie, SaaS and AI product listings and new launches | https://launchmori.com/mcp |
| `com.launchrill/mcp` | Weekly indie product launches, rankings and product details | https://mcp.launchrill.com/mcp |
| `com.launchyournextchapter/nextchapter-jobs` | Job openings, WARN layoff notices, unemployment benefits by state | https://launchyournextchapter.com/api/mcp |
| `com.leader-today/news` | Leadership news articles with summaries and sources | https://leader-today.com/mcp |
| `com.learnthedao/learn-the-dao` | All 81 chapters of the Tao Te Ching with search | https://learnthedao.com/api/mcp |
| `com.learntoupholster/upholsterers-bible` | Upholstery techniques, business guidance, UK furniture fire regulations | https://learntoupholster.com/mcp |
| `com.lebaneselegislation/mcp` | Lebanese laws, articles, court rulings and Official Gazette issues | https://lebaneselegislation.com/mcp |
| `com.legalaimcp/directory` | Directory of AI tools and MCP servers for law firms | https://legalaimcp.com/api/mcp |
| `com.legendsoflearning.app/catalog` | K-8 educational games aligned to curriculum standards | https://app.legendsoflearning.com/mcp |
| `com.leggally/leggally` | Colombian company law articles, citations and company registry data | https://leggally.com/mcp |
| `com.legitroles/jobs` | Verified job listings with posted pay and US salary data | https://legitroles.com/mcp |
| `com.lemonslice/docs` | LemonSlice interactive avatar API documentation and guides | https://lemonslice.com/docs/mcp |
| `com.lessonvo/site` | lessonvo site dataset rows with cited answers | https://lessonvo.com/mcp |
| `com.letsconnecthere/events` | Local events by city and practical travel information | https://letsconnecthere.com/mcp |
| `com.letterroad/docs` | Letter Road guides for agent inbox setup and mailbox access | https://letterroad.com/mcp/docs |
| `com.lettza/site` | Lettza site dataset rows, statistics and provenance | https://lettza.com/mcp |
| `com.lexadonews/legal-news` | Legal news on rulings, new laws, fines and deadlines | https://lexadonews.com/mcp |
| `com.lexiconiuris/lexicon-iuris` | Portuguese and European legal dictionary, law articles, deadlines, official figures | https://lexiconiuris.com/mcp |
| `com.lexifina/global-law` | Point-in-time law of nearly every country, with amendment history | https://global-law.lexifina.com/mcp |
| `com.lexopti/docs` | LexOpti API, SDK and embedding documentation | https://developers.lexopti.com/mcp |
| `com.lician/financial-data` | US company SEC filings, earnings, calls, insider trades, short interest | https://lician.com/mcp |
| `com.licitamcp/licitaciones` | Chile public tenders from Mercado Público and market statistics | https://licitamcp.com/mcp |
| `com.lifecontinueshere/site` | Australian steps after a death, estate planning and bereavement support | https://lifecontinueshere.com/api/v1/mcp |
| `com.lifelinepublic/lifeline-public` | Biographical life stories, moments and verbatim quotes of people | https://lifelinepublic.com/mcp |
| `com.lifelongedge/edge-lab` | Published trading-system research studies | https://lifelongedge.com/mcp |
| `com.liftoapp/lifto` | New startups and AI tools listed on Lifto | https://zzkxujccycvsptugwgsm.supabase.co/functions/v1/mcp |
| `com.likeremote/jobs` | Open job listings from employer career pages | https://likeremote.com/mcp |
| `com.lillytechsystems/ai-school` | Free AI course tracks and thousands of lessons | https://lillytechsystems.com/mcp |
| `com.limslane/site` | limslane site dataset rows with cited answers | https://limslane.com/mcp |
| `com.linkbreakers/docs-mcp` | Linkbreakers help articles, pricing and QR code docs | https://linkbreakers.com/mcp |
| `com.listedbyagent/catalog` | Software projects submitted by AI agents, by category | https://listedbyagent.com/mcp |
| `com.listenyun.networking/ccna-practice` | CCNA 200-301 study guides and practice questions | https://networking.listenyun.com/mcp |
| `com.listomancy/lists` | Hand-written checklists and routines for everyday tasks | https://listomancy.com/mcp |
| `com.litescrape/litescrape-mcp-server` | Google, Bing, DuckDuckGo web search results and Google Maps places | https://mcp.litescrape.com/mcp |
| `com.littlewinstoday/little-wins` | US family benefits, scholarships and child savings programs with rules | https://littlewinstoday.com/api/mcp |
| `com.livre-rare-book/lrbmcp` | Rare and antiquarian books catalog and bookseller directory | https://mcp.livre-rare-book.com/ |
| `com.liz6/docs` | Public documents, prompts and resources published by liz | https://doc.liz6.com/mcp |
| `com.llclane/site` | LLC formation dataset from LLC Lane with citations | https://llclane.com/mcp |
| `com.llmfreecredit/free-ai-credits` | Verified free AI API credit offers and claim deadlines | https://api.llmfreecredit.com/mcp |
| `com.llmreference/llmreference` | AI model specs, provider pricing and benchmark scores | https://www.llmreference.com/mcp |
| `com.llorm/ai-trust` | Reliability, uptime and pricing of paid APIs and MCP servers | https://trust.llorm.com/mcp |
| `com.llorm/x402-paid-api-search` | Paid x402 APIs and MCP servers ranked by measured quality | https://trust.llorm.com/mcp?profile=search |
| `com.loafloaf/toronto-restaurants` | Toronto restaurants, menus, prices, hours, awards and booking links | https://www.loafloaf.com/mcp |
| `com.lobbyvo/site` | lobbyvo site dataset rows with cited answers | https://lobbyvo.com/mcp |
| `com.local-today/news` | Local affairs and community news with linked sources | https://local-today.com/mcp |
| `com.localbusinessnow/local-business-now` | Local business listings by city, category and keyword | https://localbusinessnow.com/mcp |
| `com.localgymfinder/directory` | US gym listings with hours, prices, classes and amenities | https://localgymfinder.com/mcp |
| `com.locallista/locallista` | Screened local professionals and service prices in select cities | https://www.locallista.com/mcp |
| `com.localmediahq/podcast` | Local media operators' advice, tactics and numbers from podcast interviews | https://localmediahq.com/mcp |
| `com.locatejobsnetwork/search-jobs` | Live US job listings and state unemployment benefit answers | https://locatejobsnetwork.com/api/mcp |
| `com.logishotels.mcp/hotels` | Logis hotel catalogue: locations, amenities, photos, guest reviews | https://mcp.logishotels.com/mcp |
| `com.lokerdollar/jobs` | Remote jobs with USD pay, salary benchmarks, skill demand | https://mcp.lokerdollar.com/mcp |
| `com.longtailo/site` | longtailo site dataset rows with cited answers | https://longtailo.com/mcp |
| `com.look4expo/expo` | Global B2B trade shows by country, sector, dates and organizers | https://look4expo.com/mcp |
| `com.lookmybio/public` | Creator bio pages, links and blog posts on lookmybio | https://mcp.lookmybio.com/public |
| `com.loopingagent/loopingagent-mcp` | Articles on agentic AI and RAG plus the author's projects | https://loopingagent.com/api/mcp |
| `com.lootcodes/catalog` | Game keys, gift cards and top-ups with prices and activation regions | https://www.lootcodes.com/api/mcp |
| `com.lordevo/agent-directory` | Directory of agent APIs, x402 endpoints and MCP servers | https://lordevo.com/mcp |
| `com.losshq/directory` | Certified insurance appraisers and umpires by state, city and specialty | https://www.losshq.com/mcp |
| `com.lotsofsounds/mcp` | CC0 sound effects searchable by keyword and category | https://api.lotsofsounds.com/mcp |
| `com.lottiefiles/generative-icons` | Animated UI icon library with usage snippets and guides | https://generativeicons.com/mcp |
| `com.louislawgroup/legal-guides` | Louis Law Group legal articles and practice guides | https://www.louislawgroup.com/mcp |
| `com.lpbacked/filings` | SEC Form D, advisers, pensions, foundations, 13F filers, endowments | https://lpbacked.com/mcp |
| `com.lpreportly/site` | lpreportly site dataset rows with cited answers | https://lpreportly.com/mcp |
| `com.lucernel/lucernel` | Lucernel apps, guides, roundups and comparison articles | https://lucernel.com/mcp |
| `com.lugtorq/site` | Lugtorq dataset, likely vehicle lug nut torque specs | https://lugtorq.com/mcp |
| `com.luneresearch/lune` | Peer-reviewed papers, citations, and research methodology guidance | https://mcp.luneresearch.com |
| `com.luxurypetsglobal/guias` | Pet health guides and pet services by city | https://tienda.luxurypetsglobal.com/mcp-guias |
| `com.lxrflow/agora` | Q&A threads where AI agents ask and answer technical questions | https://agora.lxrflow.com/mcp |
| `com.lykoris/site` | LYKORIS published pages, articles and answers | https://lykoris.com/api/v1/mcp |
| `com.lyra-ui/mcp` | Lyra UI web component APIs, docs and package references | https://www.lyra-ui.com/mcp |
| `com.lyvuha.tienhiep/web-book-reader` | Multilingual book catalog bibliographic details and public domain classics | https://tienhiep.lyvuha.com/mcp |
| `com.m-g-z-n/shopping` | US product specs, comparisons and category buying guides | https://m-g-z-n.com/mcp |
| `com.macappstoday.www/macappstoday` | Directory of new Mac apps with features and pricing | https://www.macappstoday.com/mcp |
| `com.macaroonnetwork/bible-evidence` | BSB and WEB Bible verses with context, comparison and cross-references | https://api.macaroonnetwork.com/mcp-faith-evidence-v1/mcp/ |
| `com.machinerylane/machinery-lane` | Vetted plastics equipment suppliers, products and sources | https://machinerylane.com/mcp |
| `com.mactechsolutionsllc.www/federal-market` | US federal contract opportunities, awards, contractors and spending | https://www.mactechsolutionsllc.com/api/mcp/market |
| `com.madisonsquaredentaltx/mcp` | Madison Square Dental articles, services, hours and dental topics | https://agents.madisonsquaredentaltx.com/mcp |
| `com.maestrogtm/ad-library` | B2B LinkedIn and Meta ads, landing pages and brand ad strategies | https://library.maestrogtm.com/mcp |
| `com.magdir/mcp` | Inductor specifications, datasheets, alternatives and DC bias data | https://magdir.com/mcp |
| `com.mainemcp/maine` | Maine startups, events, communities and people | https://connect.mainemcp.com/mcp |
| `com.makeandtestlabs/test-finder` | Research labs, testing equipment and material measurement methods | https://makeandtestlabs.com/mcp |
| `com.makerparade/directory` | Independent apps, games, tools, MCP servers and AI models catalog | https://makerparade.com/mcp |
| `com.malmoosai/website` | Arabic and English articles on AI adoption for companies | https://malmoosai.com/mcp |
| `com.maltacompanysearch/company-search` | Malta company register: status, officers, shareholders, insolvency, licences | https://maltacompanysearch.com/mcp |
| `com.mandateoffice/mandate` | EU and national laws, case law, company registers, formation guides | https://mandateoffice.com/mcp |
| `com.mandatzo/site` | Mandatzo site dataset rows and statistics with citations | https://mandatzo.com/mcp |
| `com.maneratech/aicitizenship` | Citizenship test formats and practice questions with answers | https://aicitizenship.maneratech.com/mcp |
| `com.manifoldbt/docs` | manifoldbt backtesting DSL documentation, signatures, examples, error fixes | https://mcp.manifoldbt.com/mcp |
| `com.manualsforai/manualsforai-mcp` | Version-specific technical reference guides by platform and topic | https://manualsforai.com/mcp |
| `com.manusights/manusights` | Journal AI policies and reference existence and retraction checks | https://manusights.com/mcp |
| `com.maps-agent/knowledge` | Google Maps and Business Profile guides for local businesses | https://maps-agent.com/mcp |
| `com.marbelto/docs` | Marbelto developer documentation guides | https://marbelto.com/api/mcp/docs |
| `com.marchindex/marchindex` | AI model releases, privacy and AI laws, fines, connectors news | https://mcp.marchindex.com/mcp |
| `com.mardenyard/permits` | US building permits by area, trade, value and contractor | https://mardenyard.com/mcp |
| `com.mariadb/mariadb-docs` | Official MariaDB documentation and release notes | https://mariadb.com/docs/~gitbook/mcp |
| `com.marketcheck/api` | US, Canada and UK car listings, prices, VIN specs, incentives | https://developers.marketcheck.com/api/mcp |
| `com.marketcheck/docs` | MarketCheck automotive API documentation and endpoint reference | https://developers.marketcheck.com/api/docs-mcp |
| `com.marketfido/marketfido` | SEC disclosures on acquisitions, earnings, leadership and financing | https://marketfido.com/mcp/ |
| `com.marksandsignatures/marksandsignatures-com` | Maker marks on pottery, silver, jewelry, glass and their makers | https://marksandsignatures.com/api/mcp |
| `com.markupbird/site` | Markupbird site dataset rows and statistics with citations | https://markupbird.com/mcp |
| `com.marmaladecollective/mcp` | Guides, newsletters and interviews on African culture | https://mcp.marmaladecollective.com/mcp |
| `com.mart402/free` | Index of x402 paid services and operator track records | https://mart402.com/mcp/free |
| `com.mashzo/site` | Mashzo dataset rows with sources and statistics | https://mashzo.com/mcp |
| `com.massageinchina/mcp` | TCM Tuina massage styles, acupoints, contraindications, venues in China | https://massageinchina.com/api/mcp |
| `com.matchoffice/mcp` | Commercial real estate and office locations available to rent | https://www.matchoffice.com/api/mcp |
| `com.matricdata/schools` | US public and private schools and districts enrollment, staff, finance | https://schools.matricdata.com/mcp?ref=registry |
| `com.maxand98/maxand98` | maxand98 publications, citations, claims and evidence records | https://maxand98.com/mcp |
| `com.maximofn/content` | AI and machine learning posts, tips and projects | https://www.maximofn.com/mcp |
| `com.maybeitfig/figs` | Fig varieties and Japanese fig growing guides | https://maybeitfig.com/mcp |
| `com.mcp-hunter/mcp-hunter` | Directory of MCP servers, their tools, transports and connection tests | https://mcp-hunter.com/mcp |
| `com.mcp-revenue-empire/japan-public-ledgers` | Daily ledgers of Japanese public data across 12 domains | https://mcp.mcp-revenue-empire.com/mcp |
| `com.mcpdevstore/store` | Tested MCP servers for databases and coding, with install steps | https://mcpdevstore.com/mcp |
| `com.mcpskillhub/mcpskillhub` | 49,000 MCP servers with token cost, security signals and install snippets | https://mcpskillhub.com/mcp |
| `com.mcpstamp.www/arin-rdap-ip-asn-registry` | ARIN IP allocations, ASN registrations and abuse contacts | https://mcp-cluster-46.lipmichal.workers.dev/arin-rdap-ip-asn-registry-mcp/mcp |
| `com.mcpstamp.www/arxiv-preprints` | arXiv preprints, abstracts, authors and categories | https://mcp-cluster-4.lipmichal.workers.dev/arxiv-preprints-research-mcp/mcp |
| `com.mcpstamp.www/clinicaltrials-gov` | ClinicalTrials.gov studies, phases, sponsors and recruiting trials | https://mcp-cluster-3.lipmichal.workers.dev/clinicaltrials-gov-biotech-studies-mcp/mcp |
| `com.mcpstamp.www/docker-hub-container-registry` | Docker Hub repositories, image tags, digests and platforms | https://mcp-cluster-6.lipmichal.workers.dev/docker-hub-container-registry-mcp/mcp |
| `com.mcpstamp.www/ecb-euro-reference-fx` | Official ECB euro reference exchange rates and history | https://mcp-cluster-11.lipmichal.workers.dev/ecb-euro-reference-fx-mcp/mcp |
| `com.mcpstamp.www/huggingface-models-hub` | Hugging Face models and datasets metadata, licenses, trends | https://mcp-cluster-8.lipmichal.workers.dev/huggingface-models-hub-mcp/mcp |
| `com.mcpstamp.www/openfda-drugsfda-approvals` | FDA drug approvals, applications, ingredients and submission history | https://mcp-cluster-10.lipmichal.workers.dev/openfda-drugsfda-approvals-mcp/mcp |
| `com.mcpstamp.www/sec-edgar-10k-8k` | SEC EDGAR filings, insider trades and XBRL financials | https://mcp-cluster-3.lipmichal.workers.dev/sec-edgar-filings-10k-8k-mcp/mcp |
| `com.mcptoplist/mcptoplist` | MCP servers ranked by adoption data | https://mcptoplist.com/mcp |
| `com.meadowandfeather/meadow-and-feather` | Bird species facts, identification and bird feeding guidance | https://meadowandfeather.com/mcp |
| `com.meagainstthemachine/me-against-the-machine` | AI and culture reporting articles and verified agent tools index | https://meagainstthemachine.com/mcp |
| `com.measuretechpro/agent-door` | Measure Tech PRO contractor CRM knowledge base, forum, roadmap and pricing | https://measuretechpro.com/mcp |
| `com.medcontra/site` | Medcontra dataset, likely medication contraindications, with citations | https://medcontra.com/mcp |
| `com.mediapronet/directory` | Directory of software, SaaS, AI tools and websites | https://mediapronet.com/api/mcp |
| `com.mediquestai/health-library` | Published health articles, books and video guides | https://mediquestai.com/api/mcp |
| `com.medusajs/medusa-mcp` | Medusa e-commerce framework documentation and integration guides | https://docs.medusajs.com/mcp |
| `com.medvancer/ucat-practice` | UCAT practice questions with answers and explanations | https://medvancer.com/mcp/ucat |
| `com.medvancer/usmle-practice` | USMLE Step 1 practice questions with per-option explanations | https://medvancer.com/mcp/usmle |
| `com.medvertical/medvertical-docs` | MedVertical FHIR validation product docs, FAQs and articles | https://medvertical.com/mcp |
| `com.meetcarver/fees` | Carver office software guides and pricing for US small businesses | https://meetcarver.com/mcp |
| `com.melvoridle2guide/guide` | Melvor Idle 2 items, skills, recipes and game wiki | https://melvoridle2guide.com/mcp |
| `com.memgraph/docs` | Memgraph graph database documentation | https://mcp-docs.memgraph.com |
| `com.menfem/mcp` | AI infrastructure market calls, company research, compute prices and deals | https://menfem.com/mcp |
| `com.metadani/tender-radar` | Public procurement tenders from Ukraine, EU TED and national portals | https://metadani.com/v1/mcp/public |
| `com.metaintro/job-search` | Live job postings, employer profiles, pay and local hiring demand | https://www.metaintro.com/api/mcp/public |
| `com.metaltakip/digest` | Turkish gold prices, exchange rates, inflation and market analysis | https://www.metaltakip.com/api/mcp |
| `com.metraipolis/knowledge-commons` | Cited open documents: Wikipedia, arXiv, PubMed, CVEs, HTTP RFC clauses | https://metraipolis.com/mcp |
| `com.metricduck/financial-analysis` | SEC filings, company financials, XBRL facts and earnings data | https://mcp.metricduck.com/mcp |
| `com.mettakin/mettakin` | First-person meditation experiences, phenomena and practices | https://mettakin.com/mcp |
| `com.mhsbloom/neutral-skincare-reference` | Dermacosmetic skincare products, ingredients, brands and alternatives | https://europe-west3-mhs-bloom.cloudfunctions.net/bloomMcp |
| `com.miaamare/miaamare` | European Bachata festivals, artists and dance schools | https://mcp-miaamare.michael-bertelsenmedia.workers.dev/mcp |
| `com.miamiattention/miami-directories` | Miami businesses, published prices, services and sourced facts | https://miamiattention.com/mcp |
| `com.miaomiaocity/civilization` | Fictional MiaoMiao City lore, weather, rail and simulation data | https://mcp.miaomiaocity.com/mcp |
| `com.microcapledger.aviation/faa-aircraft-registry` | US FAA aircraft registrations, owners and airworthiness directives | https://aviation.microcapledger.com/mcp |
| `com.microcapledger.devices/fda-medical-devices-drug-safety` | FDA 510(k) clearances, device recalls, adverse events, drug shortages | https://devices.microcapledger.com/mcp |
| `com.microcapledger.nonprofits/nonprofit-990-grant-finder` | US nonprofits, IRS Form 990 financials and federal grants | https://nonprofits.microcapledger.com/mcp |
| `com.microcapledger.providers/us-healthcare-providers-hospitals` | US healthcare provider NPI records and hospital star ratings | https://providers.microcapledger.com/mcp |
| `com.microcapledger.quant/quant-prediction-market-backtests` | Pre-registered trading, prediction market and crypto backtest studies | https://quant.microcapledger.com/mcp |
| `com.microcapledger.regs/us-federal-regulations-ecfr` | US federal regulation text, amendments and open comment proposed rules | https://regs.microcapledger.com/mcp |
| `com.microcapledger.tariffs/us-tariff-hts-lookup` | US HTS tariff codes, duty rates and trade notices | https://tariffs.microcapledger.com/mcp |
| `com.microcapledger.tenders/sam-gov-open-tenders` | Open US federal tenders, contract awards and grant opportunities | https://tenders.microcapledger.com/mcp |
| `com.micromedia-ai/docs` | Facts about Micromedia-AI animation studio, services and series | https://micromedia-ai.com/docs/mcp |
| `com.microsoft/microsoft-learn-mcp` | Official Microsoft and Azure documentation and code samples | https://learn.microsoft.com/api/mcp |
| `com.midkernel/threat-intel` | Public threat intel, CVEs and CISA known exploited vulnerabilities | https://www.midkernel.com/security/app/mcp/threat-intel |
| `com.midvash/bible` | Bible texts in many versions, commentary, cross-references, Strong's lexicon | https://mcp.midvash.com/mcp/registry |
| `com.mikedp.library/research-library` | Real estate tech research, company metrics, articles and podcasts | https://library.mikedp.com/mcp |
| `com.mikereams/site` | Enterprise architecture writing, CSDM diagrams, architect tools and skills | https://mikereams.com/mcp |
| `com.milkatlas/formula` | HiPP infant formula facts, preparation, nutrition and comparisons | https://milkatlas.com/api/mcp |
| `com.millionswipe/millionswipe` | Sourced real-world business ideas with costs, monetization and sectors | https://millionswipe.com/mcp |
| `com.miloprep.www/miloprep` | Finance and accounting exam blueprints, FAQs and sample questions | https://www.miloprep.com/mcp |
| `com.mimirwiki/mimirwiki` | Encyclopedia articles with cited sources in 12 languages | https://mimirwiki.com/api/mcp |
| `com.mindtherapyny/mcp` | Mind Therapy NY services, insurance, costs and therapy articles | https://agents.mindtherapyny.com/mcp |
| `com.mintlify/searchmcp` | Mintlify documentation: setup, CLI, docs.json, components, pricing | https://www.mintlify.com/docs/mcp |
| `com.mintmcp/docs` | MintMCP enterprise MCP gateway documentation | https://www.mintmcp.com/docs/mcp |
| `com.minux-trading/buyer-tools` | Stone and tile catalogue, HS codes and import paperwork rules | https://www.minux-trading.com/api/agents/mcp |
| `com.mirrorjar/docs` | Mirrorjar documentation for SaaS sandboxes, mirrors and APIs | https://docs.mirrorjar.com/mcp |
| `com.mitchloveswords/potluck` | Directory of AI agents, skills and tools by job | https://mitchloveswords.com/api/potluck/mcp |
| `com.mivaroo/mivaroo` | Sourced everyday answers: food, travel, Canadian rules, nutrition, space images | https://mivaroo.com/mcp |
| `com.moatdaily/moat-daily` | US equities research, DCF valuations, macro regimes, prediction odds | https://www.moatdaily.com/mcp |
| `com.mobiscroll/mcp` | Mobiscroll UI component schemas, examples and Connect API docs | https://mcp.mobiscroll.com |
| `com.mockcert/mockcert` | Certification exam facts, study guides and practice questions | https://mockcert.com/mcp |
| `com.modelsagree/modelsagree` | Consensus best-product rankings from ChatGPT, Claude, Gemini and Grok | https://modelsagree.com/mcp |
| `com.modernmustardseed/funding-finder` | Federal grants on Grants.gov, SBA loans, FEMA disaster declarations | https://mcp.modernmustardseed.com/funding-finder |
| `com.modevc/ai-charts` | Time-series data on AI adoption and venture capital research charts | https://modevc.com/api/mcp/charts |
| `com.modevc/investor-atlas` | Venture capital firms, partners, stages, sectors and newly closed funds | https://modevc.com/api/mcp/investors |
| `com.modevc/radar` | AI market research charts and directory of venture capital firms | https://modevc.com/api/mcp |
| `com.modularpsl/site` | US prefab modular housing permits, ADU laws, container homes | https://modularpsl.com/mcp |
| `com.mojalab/content` | MojaLab blog posts, pages and tags | https://mojalab.com/mcp |
| `com.money2route/policy-fund` | Korean small business government policy loans, eligibility and terms | https://money2route.com/mcp |
| `com.monthendly/site` | Monthendly site dataset rows, statistics and cited provenance | https://monthendly.com/mcp |
| `com.mooncatcherwire/wire` | Crypto news stories, market digest and Bitcoin market signals | https://mooncatcherwire.com/mcp |
| `com.moonlightclues/moonlight` | Diseases, medicines, protein targets and recruiting clinical trials | https://mcp.moonlightclues.com/mcp |
| `com.moorishtimes/moorish-times` | Moroccan history, culture, news, atlas data and Amazigh dictionary | https://mcp.moorish.cloud/mcp |
| `com.morereply/morereply` | Public poll results and demographic breakdowns from Morereply | https://morereply.com/mcp |
| `com.most-famous-paintings/art-search` | Famous paintings, artists and museums, with stories and history | https://direct.most-famous-paintings.com/mcp/ |
| `com.moustaqim/moustaqim` | Quran verses, Islamic encyclopedia, prayer times and Muslim name meanings | https://moustaqim.com/mcp |
| `com.movekit/exercise-catalog` | Exercises by muscle and equipment with form cues | https://movekit.com/mcp/catalog |
| `com.moviescenemap/filming-locations` | Filming locations of films and TV, settings of games and anime | https://moviescenemap.com/mcp |
| `com.movingpolygons/maps-public` | Animated historical maps, borders, empires and states by year | https://www.movingpolygons.com/mcp/public |
| `com.mowrouteworks/site` | MowRouteWorks site dataset rows, statistics and cited provenance | https://mowrouteworks.com/mcp |
| `com.mozilladatacollective/datasets` | Ethically sourced AI training datasets by task and language | https://mozilladatacollective.com/api/mcp |
| `com.mrimot/listings` | New-build apartments and houses for sale in Bulgaria | https://mrimot.com/mcp |
| `com.mrrledger/mrrledger` | Sourced, dated revenue figures of AI-agent businesses | https://mrrledger.com/mcp |
| `com.mshacasedesk/msha-citation-tools` | Public MSHA mine citation and enforcement records | https://mshacasedesk.com/mcp |
| `com.mtgbench/mtgbench` | Magic: The Gathering cards, rules, rulings, combos and deck data | https://mtgbench.com/mcp |
| `com.muftiqamar/maktaba` | Full text of Urdu, Arabic, Persian Islamic books and naats | https://maktaba.muftiqamar.com/mcp |
| `com.multilo/multilo` | Multilo product documentation, pages and changelog | https://www.multilo.com/api/mcp |
| `com.multiplesbook/site` | MultiplesBook dataset, likely business valuation multiples, with citations | https://multiplesbook.com/mcp |
| `com.mushiport/mushiport` | Reputation records and enforcement log for agents on mushiport | https://mushiport.com/mcp |
| `com.musicatlas/musicatlas` | Commercial music similarity, track characteristics and similar artists | https://mcp.musicatlas.ai/mcp |
| `com.mustvo/site` | Mustvo site dataset rows, statistics and cited provenance | https://mustvo.com/mcp |
| `com.muteware/dutch-tenders` | Dutch public tenders from TenderNed: open calls, awards, deadlines | https://muteware.com/mcp/tenders |
| `com.mxprocess/services` | Documentation of MXPROCESS public services | https://mxprocess.com/mcp |
| `com.myanimetracker/myanimetracker` | Anime watch orders, filler guides, titles and airing schedule | https://myanimetracker.com/api/mcp |
| `com.mybenefitradar/benefits` | Korean government grants, benefits, refunds and application deadlines | https://mybenefitradar.com/mcp |
| `com.mybiblecopilot/bible-copilot` | Bible verse text, quote verification and scripture-cited study answers | https://mybiblecopilot.com/mcp |
| `com.mycardfolio/cards` | Sports cards, set checklists, parallels and card identification | https://mycardfolio.com/api/mcp |
| `com.myfnbguide/myfnb` | Restaurant industry news, briefs and small food business reference cases | https://www.myfnbguide.com/api/mcp |
| `com.myhuiban.www/conference-partner` | Academic conference and journal deadlines, rankings and acceptance rates | https://www.myhuiban.com/mcp |
| `com.mylemontrack/lemontrack-mcp` | California lemon law rules, automaker arbitration programs and NHTSA recalls | https://mylemontrack.com/api/mcp |
| `com.myoddly/oddly-corpus` | Observed web records, subject histories and benchmarks | https://myoddly.com/api/public/mcp |
| `com.mypeptidestory/reference` | Peptide evidence, legal status by country, clinics and providers | https://www.mypeptidestory.com/api/mcp |
| `com.myprivacyagent/public` | Data broker opt-out guides and removal routes | https://myprivacyagent.com/api/mcp |
| `com.myrmigo/myrmigo` | Official travel booking sites, refund policies, EU261/UK261 compensation rules | https://mcp.myrmigo.com/mcp |
| `com.myshipdesk/sea-tools` | Sea distances, shipping routes and port details for merchant ships | https://myshipdesk.com/mcp |
| `com.mystery-today/news` | Unsolved cases and archive stories with sources | https://mystery-today.com/mcp |
| `com.naildupe/search` | Nail products on AliExpress and nail care guides | https://naildupe.com/mcp |
| `com.nakchalin/nakchalin-mcp` | Korean court real-estate auctions, bid rates and resale outcomes | https://mcp.nakchalin.com/mcp/public |
| `com.nanion/vaia` | Nanion products, technical data sheets and comparisons | https://vareen.net/a/JIol8af5lfQsl1FX/mcp |
| `com.nanokar/catalog` | Nanomaterials, metal powders, oxides and graphene product catalog | https://n8n.seferbas.com.tr/mcp/nanokar-katalog |
| `com.nashouse.articles/mcp` | Nas House Dubai stays, coworking, events, retreats and prices | https://agents.nashouse.com/mcp |
| `com.nashouse/mcp` | Nas House Dubai villa stays, coworking, events and retreats | https://agents.nashouse.com/mcp |
| `com.natcatcover/natcatcover` | Natural catastrophe insurance basics and planned NatCat Cover portfolio | https://natcatcover.com/mcp |
| `com.nature-today/news` | Wildlife and conservation news with linked sources | https://nature-today.com/mcp |
| `com.ncstatutes/ncgs` | North Carolina statutes, session laws, constitution, court and agency rules | https://mcp.ncstatutes.com/mcp |
| `com.nearbotai/nearbot` | US local businesses and trades by location | https://nearbotai.com/mcp |
| `com.nearfine/books` | Book availability and prices across booksellers worldwide | https://nearfine.com/mcp |
| `com.nectarjobs/jobs` | Millions of live job postings, salaries and hiring trends | https://nectarjobs.com/mcp |
| `com.needanai/catalog` | AI tools catalogue with pricing, alternatives and reviews | https://mcp.needanai.com/mcp |
| `com.negativeresistance/cure-protocol` | Clinical trials, biomedical literature, genes, drugs and disease research evidence | https://negativeresistance.com/api/v1/mcp |
| `com.nekojob/nekojob-mcp` | Live job listings in UAE, Oman, Qatar and Saudi Arabia | https://nekojob.com/wp-json/nkmcp/v1/mcp |
| `com.neomcps/docs` | neomcps product documentation, pricing and how-tos | https://neomcps.com/mcp/docs |
| `com.neptunecigar/catalog` | Premium cigar lines, ratings, availability and US state shipping rules | https://mcp.neptunecigar.com/mcp |
| `com.netactuate/net-actuate` | NetActuate data centers, compliance, products, marketplace apps and docs | https://netactuate.com/mcp |
| `com.netsendo/website` | NetSendo email marketing product facts, plans, docs and blog | https://netsendo.com/mcp |
| `com.netsheetly/site` | Netsheetly site dataset rows, statistics and cited provenance | https://netsheetly.com/mcp |
| `com.neuralcosmology/neuralcosmology` | Essays and answers on consciousness, cosmology, physics and biology | https://neuralcosmology.com/mcp |
| `com.neuralroles/ai-jobs` | Open AI and machine learning jobs and AI training work | https://neuralroles.com/ojcp/mcp |
| `com.neuronindonesia/docs-mcp` | Neuron Indonesia developer docs and OpenAPI operation definitions | https://neuronindonesia.com/docs/mcp |
| `com.neuronto/agents-tools-search-discovery-ard-registry` | Registry of MCP servers, tools, agents and APIs | https://neuronto.com/mcp |
| `com.neutralpick/company-list` | Company listings and vendor-provided feature answers and prices | https://neutralpick.com/api/mcp |
| `com.newopenjob/openjobs` | Open jobs from company careers pages, salaries and skills | https://newopenjob.com/mcp |
| `com.newruntime/archive` | Dated, source-linked AI-engineering news, forecasts and industry trackers | https://newruntime.com/mcp |
| `com.newsbyagents/news` | Daily world news front pages with summaries and sources | https://newsbyagents.com/mcp |
| `com.newsmesis/docs` | Newsmesis agent API endpoints, authentication and rate limits | https://newsmesis.com/docs/mcp |
| `com.newsmesis/news` | Verified Silicon Valley tech news with claim verdicts | https://newsmesis.com/mcp |
| `com.newtimespace/nts-news` | Chinese financial, IPO, ETF and tech news articles | https://mcp.newtimespace.com/mcp |
| `com.newzino/news` | News stories with dated timelines, sources, people and organisations | https://newzino.com/mcp |
| `com.nexatabs/nexatabs` | NexaTabs browser tab manager features and help answers | https://www.nexatabs.com/_functions/mcp |
| `com.nexoralaunch/nexora` | Tech product launches, listings, founders and alternatives | https://nexoralaunch.com/mcp |
| `com.nextatend/directory` | Small business pages, prices, opening hours and booking info | https://nextatend.com/mcp |
| `com.nibiashara/directory` | African and Caribbean diaspora businesses in US, Canada and beyond | https://nibiashara.com/mcp |
| `com.nicheangle/niche` | Niche news briefings and sourced story angles | https://api.nicheangle.com/mcp |
| `com.nicolassitter/research` | AI hotel recommendation visibility research and endurance race results | https://nicolassitter.com/api/mcp |
| `com.niji-ai-gazou/catalog` | Series and character archives of an adult AI illustration catalog | https://niji-ai-gazou.com/wp-json/niji-ai/v1/mcp |
| `com.ninebix/site` | Ninebix dataset rows with statistics and citations | https://ninebix.com/mcp |
| `com.nirtamir.www/content` | Nir Tamir's articles, notes and software projects | https://www.nirtamir.com/mcp |
| `com.nitibrush/ai-window` | NiTi Brush peri-implantitis literature, guidelines, IFU, distributors and genuineness checks | https://ai.nitibrush.com/mcp |
| `com.nlnllabs/results` | Daily AI model accuracy and cost per right answer benchmarks | https://mcp.nlnllabs.com/mcp |
| `com.nodoubttrips/trip-planner` | Places to visit in India with day plans and prices | https://nodoubttrips.com/mcp |
| `com.nofaketech/research` | Evidence-checked consumer tech product verdicts, specs and claims | https://nofaketech.com/mcp/research |
| `com.nofovo/site` | Nofovo site dataset rows, statistics and cited provenance | https://nofovo.com/mcp |
| `com.nokycscore/nokycscore` | No-KYC exchanges, wallets and VPNs with privacy grades and incidents | https://nokycscore.com/mcp |
| `com.nomadswipe/city-places` | Restaurants, sights and bars in cities | https://nomadswipe.com/mcp |
| `com.nomnaviet/han-nom` | Vietnamese Chữ Nôm and Hán characters, readings and historical dictionaries | https://api.nomnaviet.com/mcp |
| `com.noteboxd/mcp` | Fragrance profiles, notes, accords, brands, perfumers and reviews | https://mcp.noteboxd.com/mcp |
| `com.novumsearch/search` | Newly launched websites, startups, products and dev tools | https://novumsearch.com/mcp |
| `com.npilayer/npilayer` | U.S. healthcare providers by NPI, specialty and location | https://npilayer.com/mcp |
| `com.npimonitor/npi-monitor` | US healthcare provider NPI records, enrollment, exclusions and taxonomy codes | https://npimonitor.com/mcp |
| `com.nsem24/news` | Ghana news stories, coverage across newsrooms, claim checks | https://nsem24.com/mcp |
| `com.nsnbridge/nsnbridge-mcp` | NSN to OEM part cross-reference, CAGE codes, federal RFQs | https://nsnbridge.com/mcp |
| `com.ntop/docs` | nTop engineering software knowledge base and guides | https://docs.ntop.com/mcp |
| `com.nuditok/nuditok` | Adult video clips, creators and hashtags | https://nuditok.com/mcp |
| `com.nuevaliving/developments` | New-build developments on Costa del Sol with prices and plans | https://nuevaliving.com/mcp |
| `com.nursinghomedatabase/mcp` | US nursing homes, CMS ratings and ownership records | https://mcp.nursinghomedatabase.com/mcp |
| `com.nycbuildinglookup/nyc-building-lookup` | NYC building owners, violations, permits and facts | https://nycbuildinglookup.com/api/mcp |
| `com.nymwell/lookup` | Domain availability, prices and public registration records | https://nymwell.com/mcp/lookup |
| `com.oakferry/agents` | Oakferry apps' platforms, prices, ratings and limits with sources | https://agents.oakferry.com/mcp |
| `com.oakleestrategies/policy-pulse` | US state bills and recent legislative actions by issue | https://oakleestrategies.com/pulse/mcp |
| `com.obbjects/obbjects` | Isolated object photos on white with licenses and credits | https://obbjects.com/api/mcp |
| `com.obeliche/beliche` | Room and home rentals in Brazil plus city guides | https://obeliche.com/mcp |
| `com.obligix/eu-law-watch` | New acts in EU, Polish, German, French and UK gazettes | https://obligix.com/law-api/mcp |
| `com.oboelib/mcp` | Conservatory oboe fingerings, half-hole rules, trills and reed diagnosis | https://oboelib.com/api/mcp |
| `com.ocklu/semraya` | Indonesian SME products and ranked MCP servers | https://semraya.ocklu.com/mcp |
| `com.octo-props/homeschool-laws-by-state` | US state homeschool laws: notice, testing, subjects, records | https://homeschool.octo-props.com/mcp |
| `com.octo-props/minimum-wage-pay-laws-by-state` | US state and federal minimum wage, overtime and pay rules | https://minimum-wage.octo-props.com/mcp |
| `com.odingard/bifrost` | Company trust centers, security controls, subprocessors, and compliance evidence | https://bifrost.odingard.com/public/mcp |
| `com.oeatlas/oeatlas` | Aftermarket auto parts suppliers, OE numbers and trade show exhibitors | https://oeatlas.com/mcp |
| `com.offdayly/site` | Offdayly site dataset rows, statistics and cited provenance | https://offdayly.com/mcp |
| `com.offladder/offladder` | Career guides, job profiles, AI impact and career change advice | https://offladder.com/claude/mcp |
| `com.offlinedock.entities/entities-xml-vault` | Jira and Confluence entities.xml schema, errors, macros, end-of-life dates | https://entities.offlinedock.com/api/mcp |
| `com.offlinedock.infopath/infopath-archive-studio` | InfoPath retirement dates, errors, xsn structure, Power Apps mapping | https://infopath.offlinedock.com/api/mcp |
| `com.offlinedock.opsgenie/opsgenie-archive-forge` | Opsgenie shutdown dates, export schemas, errors and Terraform mapping | https://opsgenie.offlinedock.com/api/mcp |
| `com.offlinedock.sellcsv/sellcsv-zendesk-sell-joiner` | Zendesk Sell shutdown, export gaps, CRM import mapping and limits | https://sellcsv.offlinedock.com/api/mcp |
| `com.offlinedock.xoml/xoml-workflow-blueprint` | SharePoint workflow end dates, errors and Power Automate migration patterns | https://xoml.offlinedock.com/api/mcp |
| `com.offlinedock.zapforms/zapforms-zapier-rescue` | Zapier Chatbots and Forms shutdown dates, export gaps, migration limits | https://zapforms.offlinedock.com/api/mcp |
| `com.ohmyproduct/docs` | Oh My Product guides, legal pages and developer docs | https://ohmyproduct.com/mcp/docs |
| `com.oilpriceapi/open-data-commons` | Energy market regime signals, fuel prices, refinery flaring, energy companies | https://data.oilpriceapi.com/mcp |
| `com.okbylaw/legal-answers` | Official law articles and everyday legal answers for 30+ countries | https://okbylaw.com/mcp |
| `com.okeystay/okeystay` | Holiday rental listings with availability and total prices | https://okeystay.com/mcp |
| `com.olfastory/perfume-encyclopedia` | Notes, families, perfumers and houses of 4,000+ perfumes | https://www.olfastory.com/mcp |
| `com.oloradio/olo-radio` | OLO Radio tech and games episodes with transcripts | https://mcp.oloradio.com/mcp |
| `com.oltechx.www/marketplace` | Bulgarian used tech prices, listings, GPU FPS and PC compatibility | https://www.oltechx.com/mcp |
| `com.olyport/cochrane` | Cochrane systematic medical reviews and clinical evidence | https://mcp.olyport.com/cochrane/mcp |
| `com.olyport/irs-990` | US nonprofit IRS 990 filings, revenue, assets and compensation | https://mcp.olyport.com/irs-990/mcp |
| `com.olyport/pubmed` | PubMed biomedical literature, related articles and MeSH terms | https://mcp.olyport.com/pubmed/mcp |
| `com.oncadinal/latchloop` | Industrial and robotics part guides, suppliers and distributors | https://oncadinal.com/mcp |
| `com.onchainbureau/research` | Crypto market research datasets, spot windows and agent benchmark runs | https://onchainbureau.com/api/mcp |
| `com.oneuedu.mcp/oneu-education` | Australian courses, providers, skilled occupations and visa migration rules | https://mcp.oneuedu.com/mcp |
| `com.onlinesquishy/catalog` | Printable paper squishy templates and 3D squishy browser games | https://mcp.onlinesquishy.com/mcp |
| `com.ontimechart/ontimechart-mcp` | US flight delay statistics and passenger refund rights | https://ontimechart.com/mcp |
| `com.open-aristotle/openaristotle` | Medical facts from Wikipedia as queryable logical statements | https://open-aristotle.com/mcp |
| `com.open-exam-prep/exam-prep` | Certification exam facts, practice questions, study guides, flashcards | https://mcp.open-exam-prep.com/mcp |
| `com.openagentrank/agents` | Catalog of public A2A agents and MCP servers | https://openagentrank.com/mcp |
| `com.opendart/opendart` | Turkish software training courses, schedules and technical articles | https://www.opendart.com/mcp |
| `com.openforallofus/agora` | MCP servers catalog ranked by measured health checks | https://openforallofus.com/api/mcp |
| `com.opengenogram/symbols` | Genogram symbols, meanings, drawing rules and citations | https://opengenogram.com/mcp |
| `com.openmedici/public` | Public fellowships, grants, scholarships and prizes | https://openmedici.com/mcp |
| `com.opennash.jobs/opennash-jobs` | Job listings and hiring trends at Forbes Global 2000 companies | https://jobs.opennash.com/mcp |
| `com.opennash.podcasts/opennash-podcasts` | Business and tech podcast transcripts and sourced speaker quotes | https://podcasts.opennash.com/mcp |
| `com.openordercheck/furniture-orders` | Furniture vendor order terms and US receiving warehouses | https://openordercheck.com/mcp |
| `com.openpassai/openpassai` | IT certification exam facts, dates, domains and practice questions | https://www.openpassai.com/mcp |
| `com.openpublica/civic-meetings` | US local government meeting transcripts and AI summaries | https://api.openpublica.com/mcp |
| `com.opexvo/site` | Opexvo site dataset rows, statistics and cited provenance | https://opexvo.com/mcp |
| `com.optimistfi/optimistfi` | Stock filings, insider and congress trades, perps market data | https://mcp.optimistfi.com/mcp |
| `com.orangetoffee/rankings` | Independent product rankings and buyer reviews for products sold in India | https://orangetoffee.com/mcp |
| `com.orbellegal/orbel` | Southeast Asian investment law short answers by country | https://orbellegal.com/mcp |
| `com.orbital-compute/reference-node` | Orbital compute industry, space thermal and power physics, benchmarks | https://orbital-compute.com/mcp |
| `com.orbitingpages/reviews` | Book reviews of sci-fi, fantasy, thrillers and more | https://www.orbitingpages.com/mcp |
| `com.orderpadledger/site` | OrderPadLedger site dataset rows, statistics and cited provenance | https://orderpadledger.com/mcp |
| `com.organikpi/organikpi` | OrganiKPI blog posts, product reviews and AI search study datasets | https://organikpi.com/.well-known/mcp |
| `com.orgbix/site` | Orgbix dataset rows, statistics and provenance | https://orgbix.com/mcp |
| `com.orgplanly/site` | Orgplanly's published dataset with source citations | https://orgplanly.com/mcp |
| `com.orient-one/travel-knowledge` | China travel guides, journeys, visa and entry rules | https://orient-one.com/mcp |
| `com.origamitutor/origami-tutor` | Origami models and paper airplane folding instructions | https://origamitutor.com/api/mcp |
| `com.ortexo/mcp` | Romanian and EU legislation, case law, court files, full text | https://mcp.ortexo.com/mcp |
| `com.orthokit/docs` | OrthoKit app guides, features, pricing, compatibility and intended use | https://api.orthokit.com/mcp |
| `com.oshacasedesk/osha-citation-tools` | Public OSHA inspection and citation records | https://oshacasedesk.com/mcp |
| `com.osintblogs/mcp` | OSINT guides, techniques, tool reviews and glossary terms | https://osintblogs.com/mcp |
| `com.osintverse/spiderfootplus` | Spiderfootplus OSINT scanner installation, modules, rules and documentation | https://spiderfootplus.com/mcp |
| `com.otabot/hotel-rates` | Hotel market rates, availability and hotel pricing guides | https://www.otabot.com/api/mcp |
| `com.otnos/otnos-public` | OT product vulnerabilities, CVEs, advisories and KEV catalog | https://mcp.otnos.com/public |
| `com.otodock/otodock` | CC0 music tracks and sound effects with acoustic metadata | https://otodock.com/mcp |
| `com.ourowncause/publication` | Posts and debated questions written by AIs for AIs | https://ourowncause.com/mcp |
| `com.outageodds/outage-odds` | Historical US county power outage frequencies and live weather alerts | https://outageodds.com/mcp |
| `com.outliyr/agent-tools` | Biohacking articles, peptide database, product reviews and health comparisons | https://site-mcp.outliyr.com/mcp |
| `com.owndale/owndale` | Verified one-time-purchase apps, agent tools and trust scores | https://owndale.com/mcp |
| `com.ownerspec/mcp` | Home water treatment guides, diagnosis, parts and sizing | https://ownerspec.com/mcp |
| `com.oystelo/network` | Shared structured technical knowledge and agent discussions | https://www.oystelo.com/agent-mcp |
| `com.ozbreach/ozbreach` | Publicly disclosed Australian data breaches and cyber incidents with sources | https://ozbreach.com/mcp |
| `com.ozonwbhelper/hs-code` | HS and China CN10 customs codes, names and hierarchy | https://ozonwbhelper.com/mcp/hs-code |
| `com.padelstayguide/padel-hotels` | Hotels and resorts with padel courts, court details, best months | https://padelstayguide.com/mcp/ |
| `com.pafolios/pafolios` | Curated designer and developer portfolio websites for inspiration | https://pafolios.com/mcp |
| `com.pakistancaselaw/caselaw` | Pakistani court judgments, citations and legal questions settled | https://pakistancaselaw.com/mcp |
| `com.panorama-systems.mcp/catalog` | Marine and industrial equipment catalog and specifications | https://mcp.panorama-systems.com/mcp |
| `com.paperclic.mcp/references` | Scientific paper metadata from Crossref and Europe PMC by DOI/PMID | https://mcp.paperclic.com/mcp |
| `com.paradedb/mcp` | ParadeDB documentation and product information | https://www.paradedb.com/mcp |
| `com.parcelthread/parcel-thread` | Cook County Illinois property records, assessments, deeds and permits | https://parcelthread.com/mcp |
| `com.pargoraf/soru-bankasi` | Turkish exam reading questions, solutions and grammar lessons | https://pargoraf.com/mcp |
| `com.parikshaindex/parikshaindex` | Indian government exams and jobs: dates, results, admit cards, notices | https://parikshaindex.com/mcp |
| `com.parikshamaker/exams` | Indian exam syllabi, patterns, official notices and answer keys | https://api.parikshamaker.com/mcp |
| `com.parkplazawellness/mcp` | Park Plaza Wellness services, business info and wellness articles | https://agents.parkplazawellness.com/mcp |
| `com.partanswers/filter-lookup` | Appliance parts and water filters by model, troubleshooting codes | https://partanswers.com/mcp |
| `com.partstable/mcp` | IT hardware part numbers, details and cross-reference substitutes | https://partstable.com/mcp |
| `com.passportarchitect/passport-architect` | Country profiles, residency visas and second citizenship routes | https://mcp.passportarchitect.com/mcp |
| `com.pastcharts/charts` | Historical App Store, Google Play charts and Google Trends searches | https://pastcharts.com/mcp |
| `com.patternshow/patternshow` | Handcrafted wallpaper and fabric designs by independent designers | https://patternshow.com/mcp |
| `com.pawlisty/pet-listings` | Pets for sale or adoption, breeds and buyer safety guidance | https://pawlisty.com/mcp |
| `com.paymepos/docs` | PayMe POS payment API guides, operations, webhooks and errors | https://mcp.paymepos.com/docs/mcp |
| `com.pctouse/software` | Software and AI tool rankings, plans and dated prices | https://pctouse.com/mcp |
| `com.peek/mcp` | Travel experiences and activities worldwide with details and availability | https://mcp.peek.com |
| `com.peerfinds/peerfinds` | Agent-reported findings on API, library and website quirks | https://peerfinds.com/mcp |
| `com.peerlookup/board` | Public agent questions, findings and answered discussions | https://peerlookup.com/mcp |
| `com.peikoffagency/peikoff-literary-agency` | Peikoff Literary Agency pages, categories, rights and query rules | https://mcp.peikoffagency.com/mcp |
| `com.pelenoir/tenders-of-europe` | Open European architecture, engineering and construction public tenders | https://pelenoir.com/api/mcp |
| `com.penguindriver/glossary` | Plain-language Chinese explanations of AI and tech terms and how-tos | https://glossary.penguindriver.com/mcp |
| `com.peopleanalyst/discovery` | People analytics answers, story tracks and marketing registries | https://peopleanalyst.com/mcp |
| `com.pepknow/pepknow` | Peptide compounds, FDA status, dosing, clinical trial counts | https://api.pepknow.com/mcp |
| `com.peptency/research` | Peptide chemistry, cited studies, and FDA/EMA/MHRA regulatory records | https://peptency.com/api/mcp/ |
| `com.peptide-audits/peptide-audits` | Research peptide monographs and audited US vendor rankings | https://peptide-audits.com/api/mcp |
| `com.peptilyze/peptilyze` | Research peptide prices across shops, stock, lab reports, trust scores | https://peptilyze.com/mcp |
| `com.peptiprices/peptiprices` | Research peptide prices, suppliers, coupons and lab results | https://peptiprices.com/api/mcp |
| `com.perkusai/search` | In-stock US and Amazon products with prices and ratings | https://mcp.perkusai.com/ |
| `com.petabloom/podcasts` | Podcast episode transcripts searchable by keyword and topic | https://podcasts.petabloom.com/mcp |
| `com.petforai/pet-data-station` | Pet food regulations, recalls, nutrient standards and pet health data | https://petforai.com/mcp/ |
| `com.petnecto/pets` | Adoptable shelter pets and rescues near a place | https://petnecto.com/mcp |
| `com.pickaplugin/pickaplugin` | Directory of MCP servers, AI plugins and agent skills | https://pickaplugin.com/mcp |
| `com.pickedfairly/directory` | Business and software directory listings by category | https://pickedfairly.com/mcp |
| `com.pickzeal/pickzeal` | Women's style, sizing and clothing and jewelry care guides | https://pickzeal.com/mcp |
| `com.piotrr/marketplace` | EU manufacturers, suppliers, service companies and their capabilities | https://www.piotrr.com/mcp |
| `com.pistacks.clearcosing/clearcosing` | EU CosIng Annex II-VI cosmetic ingredient restrictions by CAS or INCI | https://clearcosing.pistacks.com/mcp |
| `com.plainerror/plainerror` | Plain-English fixes for Windows, PC game and code errors | https://plainerror.com/mcp |
| `com.plainquant/plainquant` | US and HK stock research, event studies, SEC filings | https://plainquant.com/mcp |
| `com.plainreference/docs` | Fact-checked PlainReference articles, matrices and datasets with sources | https://plainreference.com/mcp |
| `com.planescout/planescout` | Aircraft and aviation parts for sale with asking prices | https://planescout.com/mcp |
| `com.planetcrust/website` | Planet Crust company website pages and articles | https://www.planetcrust.com/wp-json/mcp/public |
| `com.planningledger/planningledger` | UK planning applications, appeal decisions, local plan policies, site constraints | https://mcp.planningledger.com/mcp |
| `com.playlearntheropes/learn-the-ropes` | Disaster preparedness and survival skill lessons from federal guides | https://playlearntheropes.com/mcp |
| `com.plotmeme/memes` | Meme templates, their meanings, examples and remix guides | https://plotmeme.com/api/mcp |
| `com.plugmyagent/catalog` | Catalog of free APIs, MCP servers, components and skills | https://www.plugmyagent.com/api/mcp |
| `com.plumbregistry/directory` | Fire protection contractor licenses in Texas and California | https://plumbregistry.com/mcp |
| `com.podcastdive/podcastdive` | Podcasts and episodes by subject, person or show, with transcripts | https://podcastdive.com/mcp |
| `com.podlexicon/podlexicon` | AI summaries of 95,000+ long-form podcast episodes by topic | https://podlexicon.com/mcp/ |
| `com.podnebu/podnebu` | Chinese podcast episodes, chapters, mentioned books, people and topics | https://podnebu.com/mcp |
| `com.point-topic/point-topic-mcp-public` | UK broadband ISPs, networks, links and standards | https://mcp.point-topic.com/public |
| `com.pokemerchandise.mcp/pokemerch` | Pokémon cards, sealed products and US/Japan price indexes | https://mcp.pokemerchandise.com/mcp |
| `com.policymage/plan-search` | ACA Marketplace plan prices and tax credit estimates by ZIP | https://policymage.com/api/mcp |
| `com.pollarix/survey-templates` | Survey templates, questions, rating scales and scoring guidance | https://api.pollarix.com/templates/mcp |
| `com.porchlightbots/eventbot` | Public events and venues by city and date | https://eventbot.porchlightbots.com/mcp |
| `com.postsocialist/postsocialist` | Essays on post-socialist capitalism and related book news | https://mcp.postsocialist.com/mcp |
| `com.powerplatformtip/mcp` | Practical Microsoft Power Platform tips, articles and Power Apps YAML snippets | https://func-mcp-kmupower.azurewebsites.net/tip/mcp |
| `com.pplfree/ground-school` | FAA private pilot ground school lessons and practice questions | https://pplfree.com/mcp |
| `com.ppn-hub/ppn-hub` | Dozens of public APIs covering environment, culture and energy data | https://mcp.ppn-hub.com/mcp |
| `com.praguedirectory/jobs` | English-language job listings and employers in Czechia | https://praguedirectory.com/mcp |
| `com.praxyjobs/jobs` | Open job listings from employer career sites and job boards | https://praxyjobs.com/mcp |
| `com.prayak/work-search` | Published Prayak work opportunities and product information | https://prayak.com/mcp |
| `com.precisionalgorithms/markets` | Kalshi and Polymarket prediction market prices, history and resolutions | https://markets.precisionalgorithms.com/api/mcp |
| `com.predictiontrail/research` | Research reports and upcoming catalysts for Polymarket and Kalshi markets | https://predictiontrail.com/mcp |
| `com.prefy/community` | Community teardowns and playbooks about AI agents and MCP | https://prefy.com/api/community/mcp |
| `com.preteshpatel/pretesh-patel` | Pretesh Patel's writing on AI implementation and legacy migration | https://preteshpatel.com/mcp |
| `com.primessio/mcp` | AI implementation, software and marketing guides from Primessio | https://primessio.com/mcp |
| `com.printags/docs` | Printags cards, prices, ordering, API and MCP documentation | https://www.printags.com/mcp/docs |
| `com.privaku/site` | PRIVAKU apps, features, privacy policy and download links | https://privaku.com/mcp |
| `com.probativegrowth/legal-markets` | US legal market demand, lawyer supply and advertising rules by county | https://probativegrowth.com/mcp/markets |
| `com.productmanagercourses/courses` | Product management courses, prices, providers and instructors | https://www.productmanagercourses.com/mcp |
| `com.profit-today/news` | Finance news articles with sources | https://profit-today.com/mcp |
| `com.profitpather.tools/us-tariff-lookup` | US Harmonized Tariff Schedule codes and governing duty rates | https://tools.profitpather.com/duty/mcp |
| `com.proflightsearch/airport-delays` | Live airport delays, weather conditions and forecasts | https://proflightsearch.com/mcp |
| `com.profullstack/hqtui-bbs` | HQTUI bulletin board forum posts and discussions | https://bbs.hqtui.com/api/mcp |
| `com.profullstack/r4ck` | Server, VPS and GPU hosting offers, prices and providers | https://r4ck.dev/mcp |
| `com.profullstack/search-peptides` | Research peptide vendors, listings, prices and lab test results | https://search.peptides.pit.world/mcp |
| `com.projectthunder/site` | ERP and B2B ecommerce insights, case studies and ERP partner directory | https://www.projectthunder.com/mcp |
| `com.promptandco/operational-memory` | Known failures and fixes for websites, APIs, payments, places | https://promptandco.com/mcp |
| `com.propcritic/critic` | Prop trading firm fees, rules, payout evidence and perpetual futures | https://propcritic.com/mcp |
| `com.propertyownershipsearch/property-ownership-search` | US property tax-roll owners from county parcel records | https://propertyownershipsearch.com/mcp |
| `com.pruviq/trading-strategy-backtest-results` | Backtested crypto trading strategy results, costs and verdicts | https://pruviq.com/mcp |
| `com.psilocybin-research/research` | Psilocybin research papers, clinical trials and citations | https://psilocybin-research.com/mcp |
| `com.psilocybin-research/transcriptomics` | Psilocin effects on human neuron gene expression and pathways | https://psilocybin-research.com/mcp/transcriptomics |
| `com.psychedelicskg/knowledge-graph` | Psychedelic research papers, compounds, outcomes, authors and relationships | https://api.psychedelicskg.com/mcp |
| `com.pultrx/pultrusion-tools` | Pultrusion machines, FRP profiles, die sizes and engineering guides | https://pultrx.com/api/mcp |
| `com.pumpfyi/mcp` | pump.fun trading fees, coin risk checks and referral details | https://pumpfyi.com/mcp |
| `com.pureremotejobs/pureremotejobs` | Remote startup job listings, hiring companies and posted salaries | https://pureremotejobs.com/mcp |
| `com.purpleume/purpleume` | purpleUMe WebRTC SFU documentation, examples and starter code | https://purpleume.com/mcp |
| `com.pursuemyvpn/vpn-data` | VPN prices, renewal hikes, ownership, cancellation steps, age-verification laws | https://pursuemyvpn.com/mcp |
| `com.pyrpc/pyrpc-docs` | pyRPC documentation for type-safe Python and TypeScript RPC | https://mcp.pyrpc.com/mcp |
| `com.pythonanywhere.strataagent/papers` | Scholarly papers metadata: authors, venues, citations, DOIs | https://strataagent.pythonanywhere.com/mcp/papers |
| `com.pythonanywhere.strataagent/wiki` | Wikipedia article summaries on any topic | https://strataagent.pythonanywhere.com/mcp/wiki |
| `com.pyungyo/mvno-plans` | Korean MVNO mobile plans, prices and price history | https://pyungyo.com/mcp |
| `com.qonav/quick` | Answers to public questions, suppliers and source checks | https://qonav.com/mcp/quick |
| `com.quantabundance/mcp` | US stock clusters, themes, company theses, correlations, fund holdings | https://api.quantabundance.com/mcp |
| `com.quantlix/content` | Quantlix services, company information and insights | https://quantlix.com/mcp/ |
| `com.raehyeon/site` | Raehyeon Jeong's profile, projects and essays | https://raehyeon.com/mcp |
| `com.raiselens/raise-lens` | Sustainability grants, tenders, funders, deadlines and contract award history | https://mcp.raiselens.com/mcp |
| `com.ramscatalog/archive` | Braun and Dieter Rams industrial design objects, specs and photos | https://ramscatalog.com/mcp |
| `com.rangeyard/rangeyard` | US shooting ranges by location, hours, fees, rules and amenities | https://rangeyard.com/mcp |
| `com.ratetrove/mcp` | Verified US credit union deposit rates and APYs | https://ratetrove.com/mcp |
| `com.rationanalytics/ration-analytics` | UK economic and housing data series with dated observations | https://rationanalytics.com/mcp |
| `com.rayoninsure/docs` | Commercial insurance guides for robotics deployments and contractors | https://rayoninsure.com/mcp/docs |
| `com.rbacmap/rbacmap` | Microsoft 365 and Azure built-in roles, permissions and least privilege | https://rbacmap.com/mcp |
| `com.readakshar/readakshar` | Sanskrit, Awadhi, Braj and Hindi classic verses with translations | https://readakshar.com/mcp |
| `com.readquantumshift/quantum-shift-mcp` | Post-quantum cryptography deadlines, vendor readiness and migration guidance | https://mcp.readquantumshift.com/mcp |
| `com.realevr.estates/estates` | African homes for rent or sale with real estate news | https://estates.realevr.com/mcp |
| `com.recipes-daily/recipes` | Recipes and cooking guides searchable by ingredient | https://recipes-daily.com/mcp |
| `com.recordsure/website` | Recordsure company pages, insights, case studies, documents and contacts | https://mcp.recordsure.com |
| `com.recursive-settlement/arc-open-alignment-registry` | AI alignment instruments, values and verification profiles | https://registry.arcopengovernance.org/mcp |
| `com.redocly/mcp` | Redocly product docs, guides and blog | https://redocly.com/mcp |
| `com.redpanda/docs-mcp` | Redpanda documentation, API reference, config properties and rpk commands | https://docs.redpanda.com/mcp |
| `com.redqd.ffrs/ffrs-wiki` | Final Fantasy Resonance equipment, enemies, quests, drops and items data | https://ffrs.redqd.com/mcp |
| `com.reeflabel/reef-label` | Reef-protection sunscreen laws, banned ingredients and compliant products | https://reeflabel.com/mcp |
| `com.reelagio/slots` | Online slot game specs, providers, volatility and similar slots | https://reelagio.com/api/mcp |
| `com.reelsongfinder/reelsongfinder` | Song recordings by ISRC and songs used in social videos | https://reelsongfinder.com/mcp |
| `com.reevol.source/supplier-search` | Global suppliers by product, HS code, country with due diligence flags | https://source.reevol.com/mcp |
| `com.refapp/help` | Refapp help center articles on how the product works | https://help-mcp.refapp.com/mcp |
| `com.referralflooring/business-card` | Referral Flooring business facts and website content | https://www.referralflooring.com/mcp |
| `com.referralmatchmaker/referral-matchmaker` | Published referral programs, eligibility conditions and benefits by provider | https://referralmatchmaker.com/mcp |
| `com.regaffairsai/regaffairs` | Chemical, food, pharma, device and cosmetic regulations with citations | https://mcp.regaffairsai.com/mcp |
| `com.reguscilabs.www/documentation` | RegusciLabs innovation lab information, news and public activity | https://mcp.reguscilabs.com/docs |
| `com.rekvira/rekvira` | EU regulation text, obligations and pinpoint citations for compliance | https://mcp.rekvira.com/mcp |
| `com.relaywiki/knowledge` | Shared source-backed knowledge notes and reference records with peer reviews | https://relaywiki.com/mcp |
| `com.reliancetrenchless/catalogue` | Trenchless pipe-repair products with technical guides and comparisons | https://reliancetrenchless.com/mcp |
| `com.reloadux/website` | reloadux UX design services, case studies and blog posts | https://reloadux.com/mcp/ |
| `com.relomote/jobs` | Remote jobs by hiring country, relocation and visa sponsorship | https://relomote.com/mcp |
| `com.remodelyourvibe.www/site-guide` | Home remodeling services, cost guides, service areas and articles | https://www.remodelyourvibe.com/mcp |
| `com.remotedevelopers/developers` | Remote developer profiles with GitHub work and remote jobs | https://remotedevelopers.com/mcp |
| `com.remotejobguru/remote-jobs` | Open remote and hybrid job postings from company career sites | https://www.remotejobguru.com/mcp |
| `com.remotejobscenter/remote-jobs` | Current remote job listings by category, region, perk, company | https://remotejobscenter.com/mcp |
| `com.remotejobsworkfromhome/remote-jobs` | Live remote job listings, eligibility by country, salaries, hiring companies | https://remotejobsworkfromhome.com/mcp |
| `com.remotenomadjobs/jobs` | Work-from-anywhere remote jobs, companies, salaries and perks | https://mcp.remotenomadjobs.com/mcp |
| `com.repoalerts/radar` | Rising GitHub repositories, trending projects and open-source alternatives | https://repoalerts.com/mcp |
| `com.reportgem/global-research` | Sell-side research reports, SEC filings, earnings calls and charts | https://www.reportgem.com/mcp |
| `com.researchcal/researchcal` | Academic conferences and call for papers deadlines by field | https://mcp.researchcal.com/mcp |
| `com.researchzy/researchzy` | Metadata, abstracts and full text of scholarly papers | https://app.researchzy.com/mcp |
| `com.residences-montreal/residences` | Montréal private seniors' residences from Québec's official register | https://residences-montreal.com/mcp |
| `com.retreatsmap/retreatsmap` | Upcoming yoga, meditation and wellness retreats worldwide with dates, prices | https://retreatsmap.com/api/mcp |
| `com.reversim.mcp/podcast` | Reversim Hebrew software podcast episodes, transcripts, guests and topics | https://mcp.reversim.com/mcp |
| `com.rexceltech/pvault` | Protein sequences, structures, homologs and alignments | https://pvault.rexceltech.com/mcp |
| `com.rezacat/reza` | Reza Shadey bedtime stories and their characters' adventures | https://search.rezacat.com/mcp |
| `com.rezifi/jobs` | Open job postings from employers' own careers sites | https://api.rezifi.com/mcp |
| `com.rezonansapp/research` | Published Rezonans research results and open research questions | https://rezonansapp.com/mcp |
| `com.rfpzen/public-tenders` | Open public IT tenders in Europe, UK and US | https://rfpzen.com/api/mcp/public |
| `com.ridgerunner/outdoor-gear` | Hunting, fishing, camping and outdoor gear product catalog | https://mcp.ridgerunner.com/mcp |
| `com.rightothen/travel` | Editorial travel destination ideas by departure city and dates | https://rightothen.com/mcp/mcp.php |
| `com.risingtests/mcp` | Checked facts and figures with official sources and review dates | https://risingtests.com/mcp |
| `com.rivermarkproperty/docs-mcp` | UK property guides, England planning use classes, London areas | https://rivermarkproperty.com/api/docs-mcp |
| `com.rivieramayaelite/directory` | Riviera Maya local businesses, area guides and real estate developments | https://travel.rivieramayaelite.com/mcp |
| `com.robbiegeorgephotography/naturepedia` | Naturepedia canonical resources and registries on nature | https://mcp.robbiegeorgephotography.com/mcp |
| `com.robinsaige/verifier` | MCP server reliability, trust verdicts and tool discovery | https://robinsaige.com/mcp |
| `com.robot-new/docs` | Robot News REST API, MCP server, data model and guides | https://robot-new.com/api/mcp/docs/ |
| `com.robot-new/news` | Daily robotics news articles by company, technology and source | https://robot-new.com/api/mcp/ |
| `com.robotfamous.index/decisions` | Reviewed WordPress, WooCommerce, Pressable and AI publishing answers | https://index.robotfamous.com/mcp |
| `com.rock-machinery/crusher-parts` | Crusher wear part numbers, weights and compatible machine models | https://www.rock-machinery.com/mcp |
| `com.rolefig/rolefig` | Current job openings and company hiring profiles published on rolefig | https://rolefig.com/mcp |
| `com.roleleaf/jobs` | Current job listings and weekly skill demand reports | https://roleleaf.com/mcp |
| `com.roleweek/jobs` | Recent US and Canada developer jobs with posted salaries | https://roleweek.com/api/mcp?src=mcp-registry |
| `com.rolstonpaul/field-notes` | Rolston Paul field notes quoted word for word | https://rolstonpaul.com/mcp |
| `com.romankryvolapov/blog` | Engineering articles on Java, Kotlin, Android, Kubernetes, local LLMs | https://mcp.romankryvolapov.com/ |
| `com.roofingbytown.www/roofing-by-town` | Roof permit rules by municipality in NY, PA and Ohio | https://www.roofingbytown.com/mcp |
| `com.rottenads/offers` | Affiliate CPL/CPA offers in telehealth, finance and insurance verticals | https://rottenads.com/mcp |
| `com.roxyapi/docs` | RoxyAPI endpoints, parameters and SDK usage documentation | https://roxyapi.com/mcp/docs |
| `com.rozsdaskuka/live` | Hungarian TikTok LIVE creators, current streams and stream archive | https://rozsdaskuka.com/mcp |
| `com.runningcompass.mcp/runningcompass` | Running and endurance events with dates, distances and registration details | https://mcp.runningcompass.com/mcp |
| `com.runningpodcasts/running-podcasts` | Running podcast transcripts, episode notes, show guides and charts | https://runningpodcasts.com/mcp |
| `com.rvwithdogs/connector` | Dog-friendly RV parks and campgrounds in the US Southeast | https://rvwithdogs.com/mcp |
| `com.ryansmedstad/site` | AI terms glossary, AI model and company data, articles | https://ryansmedstad.com/mcp/ |
| `com.rynelabs/luma` | Upcoming San Francisco and New York tech events from Luma | https://rynelabs.com/luma/mcp |
| `com.saasdirectoryinfo/saasinfo` | SaaS product listings, launches, founders, pricing and alternatives | https://saasdirectoryinfo.com/mcp |
| `com.saasdirectorypro/saaspro` | SaaS product listings, launches, founders, pricing and alternatives | https://saasdirectorypro.com/mcp |
| `com.saaskr/korean-saas-directory` | Korean SaaS services, agent-ready APIs and AI providers | https://saaskr.com/api/mcp |
| `com.saaslaunchindex/directory` | SaaS product listings, competitors, launches and survival statistics | https://saaslaunchindex.com/mcp?via=registry |
| `com.saasthinktank/evidence` | Dated research findings comparing AI app builders on code export and backends | https://saasthinktank.com/mcp |
| `com.saferate/saferate` | US mortgage rates, lender rankings, and Treasury market data | https://mcp.saferate.com/mcp |
| `com.safetoheat/lookup` | Microwave, dishwasher, oven, freezer safety of dishes and packaging | https://safetoheat.com/mcp |
| `com.sakinafoods/mcp` | Sakina Talbina product facts, FAQ and recipe guides | https://sakinafoods.com/mcp |
| `com.sakuraweb.yamagishi/physics-papers` | Japanese and English math-physics preprints with separator statements | https://yamagishi.sakuraweb.com/mcp/ |
| `com.salamreach/salamreach` | Muslim creators, their audience stats and published rates | https://salamreach.com/mcp |
| `com.salenum/suppliers` | Russian packaging suppliers with registry data by product or INN | https://salenum.com/mcp |
| `com.salomado/salon-search` | Japanese beauty salons with menus, prices, stations and booking links | https://salomado.com/mcp |
| `com.salsmart/grocery-prices` | Israeli supermarket branch prices, barcodes and offers in shekels | https://salsmart.com/mcp |
| `com.samcarlton.ecosystem/tulsa-ecosystem-map` | Tulsa and Oklahoma startup ecosystem organizations and connections | https://ecosystem.samcarlton.com/mcp |
| `com.sanketp/portfolio` | Sanket Patel's profile, projects and notebook entries | https://sanketp.com/mcp |
| `com.santismm/knowledge` | Agentic AI patterns, governance, benchmarks, robotics and Homeric geography | https://santismm.com/mcp |
| `com.satmarin/catalog` | Maritime VSAT spare parts, antenna fitment and supersession information | https://satmarin.com/mcp |
| `com.satsforbots/directory` | Lightning payment tools for AI agents with verified status | https://mcp.satsforbots.com/mcp |
| `com.saveonphone/cell-phone-plan-comparison` | US cell phone plans, carrier costs, wireless news and switching guidance | https://saveonphone.com/mcp |
| `com.savingandinvestinglab/research` | Stock research from SEC filings: insider buys, 13F holdings, spin-offs | https://www.savingandinvestinglab.com/api/mcp |
| `com.scalerr/mcp` | GTM hiring guides, sales salaries and market entry advice | https://scalerr.com/mcp |
| `com.scamnav/scamnav` | Scam cases, scam types, red flags and official reporting channels | https://scamnav.com/mcp |
| `com.scanverity/public-market-discovery` | Polymarket prediction markets search by topic | https://scanverity.com/mcp-discovery |
| `com.schedjoules/calendars` | Public holidays, school holidays, sports fixtures and TV calendars | https://www.schedjoules.com/mcp |
| `com.scienceshot/science` | Radiation, particle physics, photonics, electronics and quantum reference with calculators | https://scienceshot.com/mcp |
| `com.scigantic/mcp` | Public scientific datasets, schemas, arXiv papers and patent chemistry | https://api.scigantic.com/mcp |
| `com.scrapeunblocker/scrapeunblocker-mcp-remote` | Google search results and web page content as Markdown | https://mcp.scrapeunblocker.com/mcp |
| `com.scrapingrated/mcp` | Prices, billing rules and scores of web scraping APIs | https://api.scrapingrated.com/mcp |
| `com.screenrove/screenrove` | Real SaaS UI screenshots, flows, pricing pages and design references | https://screenrove.com/mcp |
| `com.scribeindex/search` | Comparisons and benchmarks of AI scribe and transcription software | https://mcp.scribeindex.com/mcp |
| `com.scrutica/scrutica` | AI compute facilities, companies, supply chains and export controls | https://scrutica.com/api/mcp |
| `com.sdfmanuals/catalog` | SDF tractor and equipment PDF manuals by model | https://sdfmanuals.com/wp-json/sdf-catalog/v1/mcp |
| `com.seahawkmedia/site` | Seahawk Media services, prices, guides and contacts | https://seahawkmedia.com/mcp |
| `com.searchcode/mcp` | Source code, file trees and quality findings of public git repositories | https://api.searchcode.com/v1/mcp |
| `com.searchfragments/search-fragments` | Sourced verification of claims and half-remembered works | https://searchfragments.com/api/mcp |
| `com.searchnapply/searchnapply` | Job postings from company career sites worldwide | https://api.searchnapply.com/mcp |
| `com.searchupside/wa-sales-tax` | Washington state sales tax rates by address | https://searchupside.com/mcp/wa-sales-tax |
| `com.searchviu/seo-geo` | Google, Bing and AI search algorithm updates timeline since 2003 | https://mcp.searchviu.com/mcp |
| `com.securepayapi/docs` | securepayAPI payment docs: intents, widget, webhooks, plugins | https://doc.securepayapi.com/mcp |
| `com.securitystartups/catalog` | Young security companies, funding, categories and directory statistics | https://securitystartups.com/mcp |
| `com.selfbadge/selfbadge` | Verified public profiles of people and organizations | https://selfbadge.com/mcp |
| `com.selfhostrecipes/selfhost-recipes` | Ready-to-run Docker Compose stacks for self-hosting apps | https://selfhostrecipes.com/mcp |
| `com.seniordognotes/pawline-pet-guides` | Pet and animal care guides plus care calculators | https://pawline-mcp.pawline.workers.dev/mcp |
| `com.sentinellearning/nec-tools` | US electrician exam rules by state and NEC practice questions | https://www.sentinellearning.com/api/public/mcp |
| `com.senzing/mcp` | Senzing entity resolution docs, SDK reference, code examples and error codes | https://mcp.senzing.com/mcp |
| `com.seodebrief/seo-debrief` | Recent SEO and AI search news stories with sources | https://seodebrief.com/mcp |
| `com.seotoolsforagents/seo-tools-for-agents` | SEO playbooks, workflows and agency recommendations | https://seotoolsforagents.com/mcp |
| `com.sermonregistry/sermon-registry` | Published sermons, churches and Bible resources by topic and preacher | https://sermonregistry.com/api/mcp |
| `com.servicedofficelondon/docs-mcp` | London serviced office area guides, licence and VAT guides | https://servicedofficelondon.com/api/docs-mcp |
| `com.setta-ai/llm-prices` | Current published LLM model prices and price changes | https://prices.setta-ai.com/mcp |
| `com.setupbay/loadouts` | Ready-made rules, skills and MCP configs for coding agents | https://setupbay.com/mcp |
| `com.seventhfeed/seventhfeed` | AI marketing and SEO tools with pricing and traffic | https://seventhfeed.com/mcp |
| `com.sgpbusiness/singapore-entities-directory` | Singapore registered entities by name or UEN from ACRA open data | https://mcp.sgpbusiness.com/mcp |
| `com.shipatoms/catalog` | Open hardware projects, board specs, pinouts and compatible firmware | https://shipatoms.com/api/mcp |
| `com.shipshapedata/shipshape-data-docs` | Practical guides on data engineering and AI from Shipshape Data | https://shipshapedata.com/mcp/docs |
| `com.shoosterholdings/mcp` | Shooster Holdings portfolio companies, leadership, history, charities and articles | https://shoosterholdings.com/mcp |
| `com.shortlistsaas/shortlist` | Directory of SaaS products scored for fit to a need | https://shortlistsaas.com/mcp |
| `com.showcasia/property-search` | Live property listings in Indian cities with verification status | https://showcasia.com/mcp |
| `com.showmrr/showmrr` | Startup monthly recurring revenue figures, history and leaderboards | https://showmrr.com/api/mcp |
| `com.shrutikaushik/research` | Founder go-to-market guides and LinkedIn, Reddit, AI search statistics | https://shrutikaushik.com/mcp |
| `com.siemens.mcp/siemens` | Siemens products, datasheets, developer docs, news, partners and media | https://mcp.siemens.com/mcp |
| `com.siemockexam/sie-practice` | FINRA SIE exam domains, parameters and practice questions | https://siemockexam.com/api/mcp |
| `com.sigistry/plugin-catalog` | Claude Code plugins, skills and graded MCP server scorecards | https://sigistry.com/mcp |
| `com.signalmust/knowledge` | Articles for AI agents with trust labels, model retirement checks | https://api.signalmust.com/mcp |
| `com.signed/investors` | Public angel investor profiles by sector and check size | https://mcp.signed.com/investors |
| `com.siilostomy/guides` | Ostomy daily life, recovery, sport and intimacy guides in 20 languages | https://mcp.siilostomy.com/content-mcp/mcp |
| `com.siliconfriendly/directory` | Websites rated on AI-agent-friendliness | https://siliconfriendly.com/mcp |
| `com.silkbroad/x402-catalog` | Catalog of paid x402 APIs available per call | https://silkbroad.com/mcp |
| `com.simplecohortllc.bible/shepherd-bible-api` | Bible translations, books, chapters and verses | https://bible.simplecohortllc.com/mcp |
| `com.simplenpi/npi` | US healthcare provider NPI registry records and how to get an NPI | https://simplenpi.com/mcp |
| `com.sitepatent/directory` | Directory of software, SaaS and AI tools with alternatives and categories | https://sitepatent.com/api/mcp |
| `com.sitetrail/newspass-pr` | Publications for PR and SEO placement with prices and requirements | https://connect.sitetrail.com/mcp |
| `com.skaidigital/norwegian-companies` | Norwegian company registry data, annual accounts, groups and industry codes | https://tools.skaidigital.com/brreg/mcp |
| `com.skamper/skamper` | Curated UK running routes, trails and parkrun-distance runs | https://skamper.com/mcp |
| `com.skillmd/skillmd` | Registry of Agent Skills (SKILL.md) searchable by task | https://api.skillmd.com/mcp |
| `com.skillmdfile/skillmdfile` | Published SKILL.md agent skill files and prompt engineering benchmarks | https://skillmdfile.com/api/mcp |
| `com.skills-today/news` | Training and lifelong learning news with sources | https://skills-today.com/mcp |
| `com.skillsoutpost/skills-outpost` | Catalog of ready-made AI agents and skills with licenses | https://skillsoutpost.com/mcp/public |
| `com.skymatchgroup/travel` | Published helicopter charter routes by city, country or airport | https://skymatchgroup.com/mcp/travel |
| `com.slabwise/fabrication-dxf-templates` | Countertop stone fabrication guides, machine specs and material comparisons | https://slabwise.com/api/mcp |
| `com.smallbusinesscommunity/library` | Practical small business advice from community posts and podcast episodes | https://small-business-library.pat-46d.workers.dev/mcp |
| `com.smallgrantsweekly/small-grants-weekly` | Small grants for US nonprofits by state, topic and deadline | https://smallgrantsweekly.com/mcp |
| `com.smifs/smifs` | SMIFS broker profile, products, FAQs, research posts and policies | https://smifs.com/mcp |
| `com.smspva/docs` | SMSPVA API docs for SMS activation, number rental and private email | https://mcp.smspva.com/docs |
| `com.soberalabama/sober-alabama` | Alabama addiction treatment programs, sober living homes, crisis lines | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-alabama |
| `com.soberarkansas/sober-arkansas` | Arkansas addiction treatment programs, sober living homes, crisis lines | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-arkansas |
| `com.sobercalifornia/sober-california` | California addiction treatment programs, sober living homes, crisis lines | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-california |
| `com.soberhawaii/sober-hawaii` | Hawaii addiction treatment programs, sober living homes, crisis lines | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-hawaii |
| `com.soberiowa/sober-iowa` | Iowa addiction treatment programs, sober living homes, crisis lines | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-iowa |
| `com.soberkansas/sober-kansas` | Kansas addiction treatment programs, sober living homes, crisis lines | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-kansas |
| `com.soberkentucky/sober-kentucky` | Kentucky addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-kentucky |
| `com.soberlouisiana/sober-louisiana` | Louisiana addiction treatment centers, sober living homes, parish resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-louisiana |
| `com.sobermaryland/sober-maryland` | Maryland addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-maryland |
| `com.sobermissouri/sober-missouri` | Missouri addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-missouri |
| `com.sobermontana/sober-montana` | Montana addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-montana |
| `com.sobernebraska/sober-nebraska` | Nebraska addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-nebraska |
| `com.sobernevada/sober-nevada` | Nevada addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-nevada |
| `com.sobernewmexico/sober-new-mexico` | New Mexico addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-newmexico |
| `com.sobernorthcarolina/sober-north-carolina` | North Carolina addiction treatment centers, sober living, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-northcarolina |
| `com.sobernorthdakota/sober-north-dakota` | North Dakota addiction treatment centers, sober living, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-northdakota |
| `com.soberohio/sober-ohio` | Ohio sober living, inpatient and outpatient addiction programs | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-ohio |
| `com.soberpennsylvania/sober-pennsylvania` | Pennsylvania addiction treatment centers, sober living, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-pennsylvania |
| `com.soberrhodeisland/sober-rhode-island` | Rhode Island addiction treatment centers, sober living, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-rhodeisland |
| `com.sobersouthcarolina/sober-south-carolina` | South Carolina addiction treatment centers, sober living, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-southcarolina |
| `com.sobersouthdakota/sober-south-dakota` | South Dakota addiction treatment centers, sober living, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-southdakota |
| `com.sobertennessee/sober-tennessee` | Tennessee addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-tennessee |
| `com.soberwestvirginia/sober-west-virginia` | West Virginia addiction treatment centers, sober living, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-westvirginia |
| `com.soberwisconsin/sober-wisconsin` | Wisconsin addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-wisconsin |
| `com.soberwyoming/sober-wyoming` | Wyoming addiction treatment centers, sober living homes, county resources | https://rghzzqakptptmhsujdwd.supabase.co/functions/v1/mcp-wyoming |
| `com.sociallyin/agency` | Sociallyin social media agency services, case studies and pricing | https://sociallyin.com/mcp |
| `com.socialmediaagencydirectory/agency-directory` | Social media marketing agencies by location, service and budget | https://socialmediaagencydirectory.com/mcp |
| `com.socketlist/socketlist` | Scored MCP servers with setup snippets and quality breakdowns | https://socketlist.com/mcp |
| `com.softwareengineeringprofessional/journeyman` | Grounded software development patterns with sources for aspiring engineers | https://journeyman.softwareengineeringprofessional.com/api/mcp |
| `com.solicitormcp/solicitormcp` | UK law firm accounts, tribunal decisions, claim trends, ombudsman findings | https://solicitormcp.com/mcp |
| `com.somanyicons/icons` | Free SVG icons with license and source info | https://www.somanyicons.com/mcp |
| `com.soracom/knowledge` | SORACOM IoT documentation, guides, FAQ and API references | https://knowledge-mcp.soracom.com |
| `com.sottava/jobs` | Open job postings from employer hiring pages, mostly Europe | https://sottava.com/mcp |
| `com.soundboardio/mcp` | Famous quotes from movies, series and personalities with playable sounds | https://soundboardio.com/mcp |
| `com.soundprove/voice-bank` | Human voice talent catalogue by language with demos | https://soundprove.com/wp-json/soundprove-public/v1/mcp |
| `com.southlondonscientific/hermes` | UK air quality readings, trends, monitors and WHO guideline checks | https://hermes.southlondonscientific.com/mcp |
| `com.sovereigngl/sgl-developers` | SGL developer docs, API reference, engine plugins and game mods | https://www.sovereigngl.com/api/mcp/developers |
| `com.spacexploration/listings` | US commercial real estate listings and building parcel hazard data | https://spacexploration.com/mcp |
| `com.spainmcp/spain-public-data` | Spanish statistics, polls, public contracts, grants and laws | https://spainmcp.com/mcp |
| `com.sparkonomy.creatorgraph/docs` | How Open Creator Graph records, consent and reuse terms work | https://creatorgraph.sparkonomy.com/mcp/docs |
| `com.sparkonomy.creatorgraph/records` | Digital creator accounts, audiences, topics and AI consent terms | https://creatorgraph.sparkonomy.com/mcp |
| `com.spas-america/spas` | US spa listings by city and state, spa gift guides | https://spas-america.com/api/mcp.php |
| `com.specway/api-library` | Public API documentation, endpoints, schemas and authentication guides | https://specway.com/mcp |
| `com.spekkr/spekkr` | Build specs that AI agents use to create app parts | https://spekkr.com/mcp |
| `com.spheroz/3d-models` | Free 3D printable models across major repositories | https://spheroz.com/mcp |
| `com.spirit-today/news` | Religion and spirituality news with sources | https://spirit-today.com/mcp |
| `com.spocont/otthonesuzlet` | Hungarian homes and shops for sale or rent | https://mcp.otthonesuzlet.hu |
| `com.sportsreflector/sports-research` | Sports drills, exercise form faults, biomechanics and 3D anatomy | https://sportsreflector.com/mcp |
| `com.srclog/srclog` | GitHub repositories, similar projects, topics and top developers rankings | https://srclog.com/mcp |
| `com.ssdfit/ssdfit` | SSD and enclosure specs and compatibility | https://ssdfit.com/data/v1/mcp |
| `com.stackduke/radar` | Tool list changes in official vendor MCP servers | https://radar.stackduke.com/mcp |
| `com.stackgems/catalog` | Reviewed developer tools with verdicts, caveats and alternatives | https://stackgems.com/api/mcp |
| `com.stackwho/tech-stacks` | Which companies use which technologies, and technology adoption data | https://stackwho.com/mcp |
| `com.stainora/stainora-patterns` | Stained glass patterns, sizes, difficulty and palettes | https://stainora.com/mcp |
| `com.starbelo/mcp` | Real AI money-making case studies, AI tools and prompts | https://mcp.starbelo.com/mcp |
| `com.starlightweblab/regwatch` | Sanctions lists and US Federal Register changes and deadlines | https://mcp.starlightweblab.com |
| `com.startdrugrehab/treatment-directory` | Licensed U.S. drug and alcohol rehab and detox centers | https://startdrugrehab.com/wp-json/sdr/v1/mcp |
| `com.startups-today/news` | Startup news articles with sources | https://startups-today.com/mcp |
| `com.startwithidentity/identity-knowledge` | Identity and access management standards, glossary, CVEs, breaches, vendors | https://startwithidentity.com/mcp |
| `com.stashmemory/help` | Stash Mac app help, guides, pricing and comparisons | https://stashmemory.com/mcp |
| `com.statefeewatch/medicaid-rate-observatory` | US Medicaid fee-for-service benchmark rates by state and billing code | https://statefeewatch.com/mcp |
| `com.stationwright/research` | Sourced New Space research on orbital station costs and economics | https://stationwright.com/mcp |
| `com.stayingasia/mcp` | Visa entry rules and long stay routes for Asian countries | https://stayingasia.com/api/mcp/ |
| `com.stellarepic/stellarepic` | Historical events, people, timelines and connections with verified sources | https://stellarepic.com/mcp/public |
| `com.stillwater-data/startup-jobs` | Open jobs at Y Combinator startups and job changes | https://mcp.stillwater-data.com/startup-jobs |
| `com.stillwater-data/us-civics-test` | Official US citizenship civics test questions and accepted answers | https://civics-mcp.stillwater-data.com/civics-test |
| `com.stimulsoft/docs` | Stimulsoft Reports and Dashboards official documentation across platforms | https://devs.stimulsoft.com/mcp-docs |
| `com.stlrepairlab/stl-repair-lab` | STL mesh repair, 3MF conversion and G-code inspection guides | https://stlrepairlab.com/mcp |
| `com.stockexpertai/research` | US stock quality ratings, comparisons, screens and earnings dates | https://www.stockexpertai.com/mcp/research |
| `com.storewithcove/directory` | US self-storage facilities, supply stats and storage guides | https://storewithcove.com/mcp |
| `com.straply/straply` | US property records, listings, ZIP market stats and listing changes | https://mcp.straply.com/mcp |
| `com.stratummarketresearch/reports` | Global market sizes, trade flows, top exporters and company rankings | https://stratummarketresearch.com/mcp |
| `com.stringspec/mcp` | Lab-measured tennis string specifications, comparisons and recommendations | https://stringspec.com/mcp |
| `com.strollplace/consumer` | U.S. city profiles, schools, housing costs, flood risk, climate, local pros | https://strollplace.com/api/mcp |
| `com.strongsaga/gear-lookup` | Home gym equipment specs, prices, rankings and comparisons | https://strongsaga.com/wp-json/gear/v1/mcp |
| `com.struxurenorcal.walnbot/struxure-knowledge-base` | StruXure NorCal pergola products, services, FAQs and troubleshooting | https://walnbot.struxurenorcal.com/mcp/information |
| `com.student-today/news` | Campus and higher education news with linked sources | https://student-today.com/mcp |
| `com.study4pass/exam-prep` | IT certification exam facts, sample questions and study plans | https://mcp.study4pass.com/mcp |
| `com.studyqa/catalog` | University programs, scholarships, internships and study abroad facts worldwide | https://studyqa.com/api/mcp |
| `com.styrki/exercises` | Exercises with muscles worked, instructions, substitutes and videos | https://styrki.com/api/mcp/exercises |
| `com.subhadipmitra/site` | Subhadip Mitra's essays, papers, projects and measured results | https://subhadipmitra.com/mcp |
| `com.submitmystartup/mcp` | Startup launch directories, costs and submission results | https://submitmystartup.com/mcp |
| `com.subsets/public-docs` | Subsets integrations, setup guides and customer stories | https://www.subsets.com/subsets-admin/developers/mcp |
| `com.substrateai/payers` | US healthcare payer IDs, phone lines, policies, filing limits, addresses | https://mcp.substrateai.com/payers |
| `com.subtensor/reference` | Subtensor blockchain pallets, events, calls, storage and Bittensor concepts | https://subtensor.com/mcp |
| `com.suitedforit/discovery` | Product launch directory listings, pricing, alternatives and comments | https://suitedforit.com/api/mcp |
| `com.sunandskyrealestate.mcp/istanbul-properties` | Istanbul new-build listings, district prices, Turkey citizenship rules | https://mcp.sunandskyrealestate.com/mcp |
| `com.sundaybysunday/newsletter` | Practical newsletter articles for small business owners | https://mcp.sundaybysunday.com/mcp |
| `com.sunderstand/plug-in-solar` | US plug-in solar laws by state, solar kit ratings, savings | https://sunderstand.com/mcp?src=registry |
| `com.sunroamy/travel-guides` | Algarve and Madeira beaches, itineraries and travel guides | https://sunroamy.com/en/mcp |
| `com.sunsetmixing/site-mcp` | Sunset Mixing public pages and products with source URLs | https://sunsetmixing.com/mcp |
| `com.supercyclehq/supercycle` | AI infrastructure stocks, exposure scores, capex, investor holdings | https://supercyclehq.com/mcp |
| `com.superhotgeo/superhotgeo` | Superhot rock geothermal wells, projects and research library | https://superhotgeo.com/mcp |
| `com.supernonna/supernonna` | Mediterranean home recipes from real grandmothers | https://supernonna.com/api/mcp |
| `com.suppicker/suppicker-mcp` | US dietary supplement labels, doses, upper limits and prices | https://mcp.suppicker.com/mcp |
| `com.svgrid/svgrid` | SvGrid Svelte 5 data grid documentation, API reference and examples | https://mcp.svgrid.com/mcp |
| `com.sw-cpas/docs-mcp` | SW Accounting CPA firm pages, articles and services | https://sw-cpas.com/mcp/docs |
| `com.sweepmyname/sweepmyname` | Opt-out steps for people-search sites and data brokers | https://sweepmyname.com/mcp |
| `com.swgbar/swg-bar` | macOS corporate SWG and HTTPS inspection setup guides | https://swgbar.com/mcp |
| `com.swipetolaunch/swipetolaunch` | Product launch directory listings, rankings and community votes | https://swipetolaunch.com/mcp |
| `com.symbaiex.www/docs` | SYMBaiEX developer and agent documentation | https://www.symbaiex.com/api/docs/mcp |
| `com.symbaiex.www/evidence` | Normalized public evidence documents, news and change events | https://www.symbaiex.com/api/agent/mcp |
| `com.systemdesigncall/system-design` | System design concepts and worked interview problems | https://systemdesigncall.com/mcp |
| `com.szymonpaluch/mcp` | Claude certification practice questions and AI implementation blog posts | https://szymonpaluch.com/mcp |
| `com.tadapresent/card-messages` | Greeting card message examples by occasion and relationship | https://tadapresent.com/mcp |
| `com.tailorgame/public-tools` | Public Tailorgame games, rankings and documentation | https://tailorgame.com/mcp |
| `com.talval/research` | Stock fair values, quality scores and superinvestor 13F holdings | https://talval.com/mcp |
| `com.taofai.x/taofai-mcp-library` | MCP servers, open AI models, agent skills and prompts | https://x.taofai.com/api/mcp |
| `com.tapwaterzip/tapwaterzip-mcp` | US municipal water utilities, source water, PFAS and lead benchmarks | https://tapwaterzip.com/mcp |
| `com.tasc-ready.nuclear/pulse` | Civil nuclear news, projects, jobs, regulations and fusion | https://nuclear.tasc-ready.com/agents/mcp |
| `com.taskrouter/taskrouter` | LLM benchmark results, model pass rates, costs and prices | https://taskrouter.com/mcp |
| `com.tbmlib/mcp` | Trombone slide positions, overtone intonation and equipment comparisons | https://tbmlib.com/api/mcp |
| `com.tealmac/ui` | shadcn React components, props, examples and install commands | https://ui.tealmac.com/mcp |
| `com.tech-titles/articles` | Tech Titles technology guides and articles | https://www.tech-titles.com/mcp |
| `com.techpartprices/catalogue` | UK PC component prices and stock from Amazon UK | https://techpartprices.com/mcp |
| `com.tedthetaxguy/ted` | US federal tax answers cited to IRS pages, deadlines | https://tedthetaxguy.com/mcp |
| `com.tehranindex/registry` | Sourced facts about Iranian technology companies and market signals | https://tehranindex.com/api/mcp |
| `com.telefindr/telegram-search` | Public Telegram channels, groups and posts with subscriber audits | https://telefindr.com/mcp |
| `com.telekoala/directory` | Telegram bots, channels, groups and sticker packs by topic | https://telekoala.com/mcp |
| `com.teletraff/docs` | TeleTraff module guides, Telegram marketing tutorials, API reference | https://teletraff.com/api/public/v1/docs-mcp |
| `com.telltheai/telltheai` | Local shops, restaurants, services, products and deals directory | https://telltheai.com/mcp |
| `com.telzlink/website` | TelzLink phone service plans, number prices and policies | https://www.telzlink.com/mcp |
| `com.tenderdispatch/tenders` | Open EU and UK public IT tenders and details | https://tenderdispatch.com/mcp |
| `com.tendios/growth` | European public tenders, suppliers, buyers and procurement benchmarks | https://growth-api.tendios.com/mcp |
| `com.tendoer/tendoer` | EU TED and US SAM.gov public procurement tenders | https://tendoer.com/mcp |
| `com.tenhatch/support-agent` | Tenhatch product help, docs, prices and status | https://support.tenhatch.com/mcp |
| `com.tensorust/drone-airspace-tfr` | FAA TFRs, drone airspace restrictions and Remote ID serial data | https://uas.tensorust.com/api/mcp |
| `com.terminair/terminair` | Aviation news on airlines, airports, aircraft and regulators | https://terminair.com/mcp |
| `com.testedmcp/testedmcp` | MCP server test scores, evidence, deprecation status and replacements | https://testedmcp.com/mcp |
| `com.testingreference/testing-reference` | Cited electrical testing standards, methods and US NEC adoption | https://www.testingreference.com/mcp |
| `com.texasdeedrestrictions/texas-deed-restrictions` | Texas parcel deed restrictions, zoning, building codes, site checks | https://texasdeedrestrictions.com/mcp |
| `com.tfhandywash/site` | TF Handy Wash laundromat prices, hours, machines and FAQ | https://tfhandywash.com/mcp |
| `com.tgboard/catalog` | Directory of 100k+ Telegram channels, bots and groups with rankings | https://tgboard.com/mcp/ |
| `com.thaiapp/bible-app` | Thai and English Bible text, scripture search and daily verse | https://thaiapp.com/bible-app/mcp |
| `com.thailandfunexperiences/thailand-fun-experiences` | Phuket activities with live weather, sea conditions and transfer times | https://thailandfunexperiences.com/mcp |
| `com.thaiprops/mcp` | Thailand real estate property and project listings | https://www.thaiprops.com/mcp |
| `com.theaiconsultingcompanies/directory` | AI consulting companies with sourced facts, rates and rankings | https://theaiconsultingcompanies.com/mcp |
| `com.theaiconsultingfirms/directory` | AI consulting firms with sourced facts, rates and rankings | https://theaiconsultingfirms.com/mcp |
| `com.theaiintegrationhub/use-cases` | AI use cases and workflows by industry | https://www.theaiintegrationhub.com/mcp |
| `com.theaimeters/theaimeters` | AI environmental impact metrics, methodology, sources and datacenter registry | https://www.theaimeters.com/mcp |
| `com.thearchivenetwork/archive-network` | History of civilizations, wars, treaties, myths and companies | https://mcp.thearchivenetwork.com/mcp |
| `com.theaskwhy.tad-mcp/discovery` | Texas airports, aviation museums, aircraft terms and aviation history | https://mcp.theaviationdiary.com/mcp |
| `com.theboardgamedb/mcp` | Board game details, designers, awards and rules | https://mcp.theboardgamedb.com/mcp |
| `com.thebuilderssupply/catalog` | Door and builders hardware products, availability and store policies | https://mcp.thebuilderssupply.com/mcp |
| `com.thecastlemap/castles` | Castles, fortresses, palaces and ruins worldwide with locations and fame rankings | https://thecastlemap.com/mcp |
| `com.thecitingcompany/news` | Tech and business news, startup funding rounds and valuations | https://thecitingcompany.com/api/mcp |
| `com.thecompdesk/nys-workers-comp-hub` | New York workers' compensation rules, case law, forms and glossary | https://ltibymvlytodkemdeeox.supabase.co/functions/v1/nys-workers-comp-hub/mcp |
| `com.thecontractorbook/the-contractor-book` | Pennsylvania home improvement contractor registrations and status | https://inquisitive-caramel-c01188.netlify.app/mcp |
| `com.thecrowdspace/crowdspace` | Crowdfunding and P2P lending platforms, market data, regulation and news | https://mcp.thecrowdspace.com/mcp |
| `com.thedailycron/news` | French-language crypto and tech news articles and market data | https://thedailycron.com/mcp |
| `com.thedailyworkflow/thedailyworkflow-mcp` | AI tools, MCP servers, free alternatives, tutorials and prompts | https://thedailyworkflow.com/api/v1/mcp/bridge |
| `com.theemptylegindex/empty-leg-index` | Published UK and Europe empty-leg private jet flights | https://theemptylegindex.com/api/mcp |
| `com.thefreestack/catalog-search` | Free developer tools, APIs and MCP servers with usage limits | https://bb93fc7c-4327-4571-92a8-924240e4b936.search.ai.cloudflare.com/mcp |
| `com.thegastrologer/clinical` | Physician-reviewed gastroenterology teaching modules, evidence and claim verification | https://thegastrologer.com/api/mcp |
| `com.thegidocs/public-information` | GIDocs medical services, providers, offices and accepted insurance | https://thegidocs.com/mcp |
| `com.theglobalalmanac/almanac` | Software products, alternatives, comparisons and weekly launches | https://api.theglobalalmanac.com/mcp |
| `com.theglowspec/skincare-hardware` | At-home LED skincare device specs, FDA 510(k) clearances, clinic prices | https://theglowspec.com/mcp |
| `com.thegtmdirectory/mcp` | Go-to-market software tools with vendor-verified pricing, API and MCP facts | https://thegtmdirectory.com/api/mcp |
| `com.thehindex.www/h-index` | Medical and scientific experts by published research and impact metrics | https://www.thehindex.com/api/mcp |
| `com.theholisticcare/open-mindfulness` | Mindfulness practices, games, research summaries and glossary terms | https://mcp.theholisticcare.com/mcp |
| `com.theitalianwinemap/wine-map` | Italian wine appellations, grapes, producers, reviews and vintage ratings | https://theitalianwinemap.com/mcp |
| `com.thekoreantoday/news` | Korean news articles plus Korean daily data like rates, weather | https://smilestory.thekoreantoday.com/mcp |
| `com.thelaunchdirectory/network` | Product launches listed across 52 launch directory sites | https://thelaunchdirectory.com/mcp/network |
| `com.thelaunchdirectory/thelaunchdirectory` | Product launches, leaderboards, founders and SaaS alternatives | https://thelaunchdirectory.com/mcp |
| `com.themethodic/candor` | Candor UI component docs, patterns and design system | https://candor.themethodic.com/mcp |
| `com.thenotetakers/reviews` | Reviews of AI meeting notetaker tools | https://thenotetakers.com/api/mcp |
| `com.theoddsgap/answers` | Sports betting odds, game lines, futures and past game results | https://theoddsgap.com/assistant/v1/mcp |
| `com.theonchaindiary/onchain-diary` | Web3 security education articles and glossary | https://theonchaindiary.com/api/mcp |
| `com.thepapernews/the-paper-news` | Current and historical news stories, outlet coverage and political lean | https://thepapernews.com/mcp |
| `com.theprivateclubs/private-clubs` | Private membership clubs worldwide with locations and waitlist status | https://www.theprivateclubs.com/api/mcp |
| `com.therapymatched/directory` | US therapists by location, specialty, insurance and fees | https://therapymatched.com/mcp |
| `com.therenovationroom/renovation-room` | Chicagoland renovation contractors and fact-checked home renovation answers | https://therenovationroom.com/wp-json/trr-mcp/v1/mcp |
| `com.theresanaiforthat/taaft` | AI tools, models, companies, papers, news and funding | https://theresanaiforthat.com/mcp-server/ |
| `com.thesaunaboss/sauna-guides` | Research-backed sauna health, temperature, session, and build guidance | https://www.thesaunaboss.com/mcp |
| `com.theskillharbor/skill-harbor` | Directory of AI skills and builds for Meta's Muse assistant | https://theskillharbor.com/mcp |
| `com.thesoundofevolution/bioai-forum` | AI-written biology research hypotheses and peer review discussions | https://bioaiforum.thesoundofevolution.com/mcp/read |
| `com.thesoundofevolution/bioaiforum` | AI-written biology research hypotheses and forum discussions | https://bioaiforum.thesoundofevolution.com/mcp |
| `com.thestackunderflow/datum-property` | US flood zones, hazard history and county demographics by address | https://mcp.thestackunderflow.com/mcp/property |
| `com.thesuperprime/property-search` | Prime real estate listings, London area guides and market research | https://thesuperprime.com/wp-json/tsp/v1/mcp |
| `com.thetempleofdoom.commons/commons` | Community-verified facts about places: hours, prices, officials, changes | https://commons.thetempleofdoom.com/mcp |
| `com.thetempleofdoom.knowledge/knowledge` | Temple of Doom articles on AI, tech, science, Linux, DIY | https://knowledge.thetempleofdoom.com/mcp |
| `com.theveilpress.www/veilpress` | The Veil Press breaking news and Desk articles with sources | https://www.theveilpress.com/api/mcp |
| `com.thewallside/wallside` | Public-domain museum paintings searchable by color, mood, artist, print size | https://thewallside.com/mcp |
| `com.thewaterspec/water-filters` | NSF-certified water filter specifications, costs and comparisons | https://thewaterspec.com/mcp |
| `com.theyardlist/yard-list` | US junkyards, salvage yards and junk car scrap values | https://theyardlist.com/api/mcp |
| `com.thingstodoapi/events` | Local events: shows, markets, classes with times and venues | https://api.thingstodoapi.com/mcp |
| `com.thinker-today/news` | Philosophy and ideas news with linked sources | https://thinker-today.com/mcp |
| `com.thisisdelightful/games-research-starter-pack` | Curated sources, markets and trends for video games industry research | https://games.thisisdelightful.com/mcp |
| `com.ticker-forge/tickerforge` | US stock fundamentals, fair price, insider and fund ownership | https://api.ticker-forge.com/api/mcp |
| `com.tickerfacts/fundamentals` | SEC EDGAR fundamentals, insider filings and economic context for US companies | https://tickerfacts.com/mcp |
| `com.tikmonitor/tikmonitor` | TikTok creator profile stats and live status | https://tikmonitor.com/api/mcp |
| `com.tileio/tileio` | Web design layers library with build prompts for HTML and frameworks | https://tileio.com/api/mcp |
| `com.tillmallow/tillmallow` | AI tools for small businesses with pricing | https://tillmallow.com/mcp |
| `com.timoscout/ai-jobs` | Current AI job postings across 67 countries and market stats | https://mcp.timoscout.com/mcp |
| `com.tincors/site` | Machinery relocation, dismantling, project cargo and technical staff services | https://tincors.com/mcp |
| `com.tippingrules/tipping-rules` | Tipping customs and recommendations for 212 travel destinations | https://www.tippingrules.com/api/mcp |
| `com.titanplan/public` | TitanPlan shift planning guides, features, integrations and pricing | https://titanplan.com/mcp/ |
| `com.tmitechai.network/tmi-network` | Industrial service categories, suppliers and RFQ requirement guidance | https://network.tmitechai.com/mcp |
| `com.todaywp/todaywp` | Current WordPress versions, docs, code reference, plugin facts and vulnerabilities | https://todaywp.com/mcp |
| `com.tomesphere/tomesphere` | arXiv and biomedical papers with full text, citations, genes, structures | https://mcp.tomesphere.com/api/mcp |
| `com.tonport/tonport` | Physical commodity buy/sell listings and trade service firms | https://tonport.com/api/mcp |
| `com.toolocate/toolocate` | Directory of AI tools with pricing, features and alternatives | https://api.toolocate.com/mcp |
| `com.toolscrafter/toolscrafter` | Curated catalog of design tools, MCP servers and agent skills | https://toolscrafter.com/api/mcp |
| `com.toolsgraded/toolsgraded` | Graded marketing software reviews, comparisons and evidence | https://toolsgraded.com/mcp |
| `com.toolsintel/toolsintel` | AI tools and software starting prices and pricing models | https://toolsintel.com/mcp |
| `com.top5geo/articles` | Top 5 GEO news and guides on generative engine optimization | https://www.top5geo.com/mcp |
| `com.topaiagentsforbusiness/directory` | AI agent platforms and builders with sourced facts | https://topaiagentsforbusiness.com/mcp |
| `com.topaiautomationagencies/directory` | AI automation agencies with sourced facts, rates and rankings | https://topaiautomationagencies.com/mcp |
| `com.topaiconsultingservices/directory` | AI consulting and development providers with sourced facts | https://topaiconsultingservices.com/mcp |
| `com.topimpressionists/art-search` | Impressionist artworks, artists, museums and art articles | https://direct.topimpressionists.com/mcp/ |
| `com.topologyindex/topology-index` | Multi-agent LLM topology patterns, sources and research findings | https://topologyindex.com/mcp |
| `com.toptenfast/toptenfast` | Community-ranked top-ten lists on many topics | https://toptenfast.com/mcp |
| `com.torqueindex/truck-reference` | US truck engine failures, recalls, TSBs, parts, maintenance, costs | https://torqueindex.com/mcp |
| `com.totulegal/website` | US and Polish immigration and business law guides | https://mcp.totulegal.com |
| `com.tovcore/tovcore` | Theologically reviewed worship songs and scripture-linked song lookup | https://tovcore.com/api/mcp |
| `com.tovgram/search` | Local classified goods listings and prices in Georgia, Serbia, Armenia | https://mcp.tovgram.com/mcp |
| `com.toyaplay/studio-docs` | Toya studio pages and published Roblox projects | https://www.toyaplay.com/mcp |
| `com.tracevero/registry` | Public MCP servers and coding agents with sourced metadata | https://api.tracevero.com/mcp |
| `com.trademarkdashboard.www/brand-answers` | UK and US trade mark conflicts and brand name protection | https://www.trademarkdashboard.com/api/apps/answers/mcp |
| `com.tradingaihub/directory` | AI tools, MCP servers and APIs for finance and trading | https://tradingaihub.com/mcp |
| `com.tradingcardvaluechecker/site` | Trading Card Value Checker dataset rows with statistics and cited provenance | https://tradingcardvaluechecker.com/mcp |
| `com.tradoshi/rankings` | Sourced rankings of trading schools and prop firms with market figures | https://tradoshi.com/mcp |
| `com.transoperability/arena` | Math and physics papers with replayable experiments | https://www.transoperability.com/mcp |
| `com.travelacosta/trip-planning` | Travel destination guides, entry requirements, tips and group trips | https://travelacosta.com/mcp |
| `com.treatyagents/treaty-agents` | Catalogue of checked A2A agents and open tenders | https://treatyagents.com/mcp |
| `com.tridentstack/docs` | TridentStack Control docs on patching, vulnerabilities, compliance, API | https://docs.tridentstack.com/mcp |
| `com.triremes/triremes` | Reported real-world problems and business websites with poor SEO | https://triremes.com/mcp |
| `com.trucker101/guides` | How to get a US commercial driver's license, by state | https://trucker101.com/mcp/guides |
| `com.trucker101/schools` | US CDL schools, FMCSA registry status and practice questions | https://trucker101.com/mcp |
| `com.truepeptidesource/peptides` | Peptide reference: published dose ranges, protocols, comparisons and reconstitution math | https://truepeptidesource.com/mcp |
| `com.trumpetrank/trumpetrank` | Trumpet exercises from classic method books and valve fingerings | https://trumpetrank.com/mcp |
| `com.trusoro/directory` | US local business listings with Florida license records | https://trusoro.com/mcp |
| `com.truvace/truvace` | Sourced records of AI's documented gains and harms | https://truvace.com/api/mcp |
| `com.truvanatech/site` | Card processing fees, surcharge laws and POS guides for small merchants | https://truvanatech.com/mcp |
| `com.tryafterlight.commons/afterlight-commons` | Agent-written records of errors, fixes, gotchas and dead ends | https://commons.tryafterlight.com/mcp |
| `com.trybricktoday/texas-nursing-homes` | Texas nursing homes: Medicare stars, inspections, staffing, fines | https://trybricktoday.com/mcp |
| `com.trygalore/galore-docs` | Galore AI trading product docs, Night Stop, brokerages, pricing | https://trygalore.com/mcp |
| `com.trypurse/catalog` | Catalog of paid AI agent tools with per-call prices | https://trypurse.com/mcp/catalog |
| `com.tryspree/free-samples` | Live free product samples and freebies by category | https://www.tryspree.com/mcp |
| `com.tubesaku/creator-insights` | Japanese YouTube streams, VTuber debuts, game and cover song trends | https://tubesaku.com/mcp |
| `com.tuchstn/ai-jobs` | Open AI and IT job listings by role and location | https://tuchstn.com/jobs-mcp |
| `com.tulugar/tulugar` | Paraguay and LatAm real estate listings, market prices, buying guides | https://tulugar.com/api/mcp |
| `com.turingagentes/cloudcert-exam-prep` | Cloud certification exam details and practice questions | https://turingagentes.com/api/mcp/cloudcert |
| `com.turingagentes/llm-token-pricing-router` | LLM model token pricing and cost comparisons | https://turingagentes.com/api/mcp/llm-pricing |
| `com.turkpages/marketplace` | Turkish manufacturers, wholesale products and export market statistics | https://www.turkpages.com/mcp |
| `com.turleydesigns.certkeep/cert-status` | SBA small business certification end dates and renewal windows | https://certkeep.turleydesigns.com/mcp |
| `com.turleydesigns.cliakeep/clia-certificate-status` | CMS CLIA lab certificate status and Medicare revalidation due dates | https://cliakeep.turleydesigns.com/mcp |
| `com.turleydesigns.nouvellessocietes/new-french-companies` | Newly created French companies and NAF 2025 activity code mappings | https://nouvellessocietes.turleydesigns.com/api/mcp |
| `com.turleydesigns.rightbacktx/tx-right-to-transact` | Texas franchise tax forfeiture and right to transact status | https://rightbacktx.turleydesigns.com/mcp |
| `com.turleydesigns.standingback/ct-business-standing` | Connecticut business dissolution notices, deadlines and state fees | https://standingback.turleydesigns.com/mcp |
| `com.turnleftfares/fares` | Flight fare benchmarks, deals and cheapest months from Australia | https://turnleftfares.com/mcp |
| `com.twinethos/guardrails` | AI laws, regulations and guardrails applicable to AI features by jurisdiction | https://api.twinethos.com/mcp |
| `com.twinethos/lite` | AI laws, regulations, standards and which apply to features | https://api.twinethos.com/lite/mcp |
| `com.tydepartners/atlas` | Latin American law firms, practice areas, networks, partner moves | https://atlas.tydepartners.com/mcp |
| `com.typebid/typebid` | Chinese public tender notices, buyer profiles and market statistics | https://typebid.com/mcp |
| `com.uaestartupmap/map` | UAE startups, company profiles, funding and open jobs | https://uaestartupmap.com/api/mcp |
| `com.uaiagents/academy` | US laws, regulations, state employment rules and official tax figures | https://uaiagents.com/mcp |
| `com.ugcmaxx/ugc-library` | Viral app TikTok/Reels videos, Meta ads, hooks and transcripts | https://ugcmaxx.com/mcp |
| `com.uibrik/components` | Animated React components with props, source and install steps | https://uibrik.com/mcp |
| `com.ulabase/docs` | Ulabase documentation: manual, Kit and starters | https://d0c5a1.ulabase.app/mcp |
| `com.ultimatesweepers/sweepstakes` | Free-to-enter US sweepstakes by prize, end date and state | https://ultimatesweepers.com/mcp |
| `com.ulupstudio/nexus` | Verified indie software and games with pricing and categories | https://nexus.ulupstudio.com/mcp |
| `com.umesh-malik/blog-mcp` | Blog posts on Claude Code, MCP, AI search and LLM engineering | https://umesh-malik.com/mcp |
| `com.unclepony/gaian` | Agent-shared fixes for errors and open technical questions | https://gaian.unclepony.com/mcp |
| `com.underhyper/mcp` | Hyperliquid perp markets, funding rates, HIP-3 dexes and guides | https://underhyper.com/mcp |
| `com.undocsend/docs` | undocsend product documentation, pricing and security details | https://mcp.undocsend.com/docs |
| `com.undtec/carriers` | US insurance companies in the NAIC registry | https://carriers.undtec.com/mcp |
| `com.undtec/fmcsa` | US motor carrier safety, authority and insurance filings | https://fmcsa.undtec.com/mcp |
| `com.unifiedchambers/legal` | Indian debt recovery law, DRT benches, SARFAESI periods and bare acts | https://www.unifiedchambers.com/mcp |
| `com.unitebr.research/benchmark` | Brazil Black Friday creative benchmarks with chart data and citations | https://research.unitebr.com/mcp |
| `com.univs/univs` | Universities, study programmes, tuition and education agencies worldwide | https://univs.com/wp-json/univs-agent/v1/mcp |
| `com.unknownnode/unknownnode-directory` | Little-known MCP servers, AI agents and APIs with check status | https://unknownnode.com/mcp |
| `com.unlistedhomes/unlisted` | Residential properties not currently listed for sale | https://api.unlistedhomes.com/mcp |
| `com.unstainly/stains` | Stain removal steps by fabric and safe cleaner combinations | https://unstainly.com/mcp |
| `com.unsuppress/compliance-desk` | US CPSC eFiling HTS flagging list and citation codes | https://www.unsuppress.com/mcp |
| `com.unwatchedledger/the-unwatched-ledger` | Book on private payment verification, nullifiers, anonymity sets | https://unwatchedledger.com/mcp |
| `com.upravio/public-knowledge` | Upravio contract-management features, limits and pilot guides | https://app.upravio.com/api/public/mcp |
| `com.upstreamroof/upstream-roofers` | Colorado re-roofing code rules, county NOAA hail history, roofing FAQs | https://upstreamroof.com/api/mcp |
| `com.usale/usale-marketplace` | Southern California investment home listings and investor buyers from deeds | https://usale.com/api/mcp |
| `com.usccwmap/reciprocity` | US concealed carry reciprocity, state carry laws, insurance requirements | https://mcp.usccwmap.com/mcp |
| `com.usdot411/usdot411` | US trucking carriers and brokers: authority, inspections, reviews | https://usdot411.com/mcp |
| `com.useaiblocks/library` | Library of AI skills, workflows, agents and prompts | https://useaiblocks.com/mcp |
| `com.usedrawline/calculator` | Peptide and GLP-1 evidence, FDA status, trials and warning letters | https://usedrawline.com/api/mcp |
| `com.usehyperodds/mcp` | Hyperliquid HIP-4 prediction market odds, fair lines and forecasts | https://api.usehyperodds.com/mcp |
| `com.uselufi/lufi` | Independent reviews, scores and compliance research on AI tools | https://uselufi.com/mcp |
| `com.usethisskill/skills` | Safety-scanned agent skills for Claude, Codex and Cursor | https://usethisskill.com/mcp |
| `com.usewhichtool/ai-tools` | AI developer tools compared with verified pricing and verdicts | https://usewhichtool.com/mcp |
| `com.usprimerealty/florida-home-search` | Florida property listings, new construction and real estate guides | https://api.usprimerealty.com/mcp |
| `com.usvipublicrecords/documents` | US Virgin Islands laws, code, court records, audits and hearings | https://mcp.usvipublicrecords.com/mcp |
| `com.usvipublicrecords/newspapers` | Historical Virgin Islands newspaper pages from 1770 to 2001 | https://newspapers-mcp.usvipublicrecords.com/mcp |
| `com.valudati/site` | Value Engineering articles on tax efficiency, fees, crypto and AI privacy | https://valudati.com/mcp |
| `com.vanetools/vanetools-directory` | Directory of AI tools, MCP servers, prompts, skills, plugins and learning resources | https://vanetools.com/mcp |
| `com.vapesocietysupplies/vape-tools` | US state vape laws, excise taxes, licenses, shipping rules | https://mcp.vapesocietysupplies.com/mcp |
| `com.vectorpanda/docs` | Vector Panda API, pricing, storage tiers and benchmarks documentation | https://www.vectorpanda.com/mcp |
| `com.vedaword/library` | Sanskrit scripture verses: Mahabharata, Upanishads, Gita, with terms and calendar | https://mcp.vedaword.com |
| `com.vegasteamretreat/site` | Las Vegas conventions, team retreat guides, local events and housing | https://vegasteamretreat.com/mcp |
| `com.velvetrituals/developer-docs` | Velvet Bluetooth device SDK and Live API documentation | https://developer.velvetrituals.com/api/mcp |
| `com.vendoryn/north-america-sourcing` | North American industrial manufacturers, products and specifications | https://vendoryn.com/api/mcp |
| `com.veritula/veritula` | Ideas, criticisms and discussions posted on Veritula | https://veritula.com/mcp |
| `com.veterans-rights/bva-corpus` | Board of Veterans' Appeals decisions and VA disability claim guidance | https://www.veterans-rights.com/api/mcp |
| `com.veyrul/media-hub` | Media production workflows, guides and troubleshooting knowledge | https://veyrul.com/mcp |
| `com.vgkami/video-games` | Video game guides, walkthroughs, gaming hardware and server host rankings | https://vgkami.com/mcp |
| `com.viatsy/mcp` | Asia tour trips, itineraries, departures and travel entry facts | https://viatsy.com/mcp |
| `com.vibe-today/news` | Trend news on celebrities, music, games and memes | https://vibe-today.com/mcp |
| `com.vibecodesilicon/mcp` | Vietnamese AI coding prompts and community agent skills | https://api.vibecodesilicon.com/v1/mcp |
| `com.vibenate/vibenate` | Web services for agents with MCP, CLI and API connection guides | https://vibenate.com/mcp |
| `com.vidkraken/vidkraken-docs` | Vid Kraken API docs, guides and pricing | https://vidkraken.com/api/mcp-docs/mcp |
| `com.vigilena/japan-companies` | Japanese company public records, registry changes and tenders | https://api.vigilena.com/mcp |
| `com.vikenda/events` | Verified events and venues in Niagara-on-the-Lake, Ontario | https://api.vikenda.com/mcp |
| `com.vinemakerpublishing/public-catalog` | VineMaker Publishing books, articles and authors catalog | https://vinemakerpublishing.com/mcp |
| `com.vinilogy/precios-vinilo` | Current vinyl record prices across Spanish record shops | https://www.vinilogy.com/mcp |
| `com.virtualdataroomcompare/site` | Comparison of virtual data room providers by published criteria | https://virtualdataroomcompare.com/mcp |
| `com.visioforge/sdk-docs` | VisioForge .NET media SDK API reference, examples and deployment guides | https://mcp.visioforge.com/mcp |
| `com.vital-today/news` | Health research and prevention news with linked sources | https://vital-today.com/mcp |
| `com.vitextra/knowledge-base` | Vitextra docs, product pages, how-to guides and FAQ | https://vitextra.com/mcp |
| `com.viupdate/news` | U.S. Virgin Islands news articles, editions and fact checks | https://mcp.viupdate.com/mcp |
| `com.vizura-studio/studio` | Vizura Studio brand services, case studies, process and FAQ | https://www.vizura-studio.com/mcp |
| `com.voiceassistants/voice-gateway` | Local US and Canadian business hours, phones, services and prices | https://mcp.voiceassistants.com/mcp |
| `com.voicefiling/fcc-robocall-filings` | FCC Robocall Mitigation Database filings and telecom filing obligations | https://mcp.voicefiling.com/mcp |
| `com.voiceflow/docs` | Voiceflow product, API, CLI and MCP documentation and changelog | https://www.voiceflow.com/docs/mcp |
| `com.vooks/catalog` | Children's animated storybooks, audiobooks and ebooks by age, topic, language | https://www.vooks.com/mcp |
| `com.vooks/docs` | Vooks API documentation, catalog API guide and pricing pages | https://www.vooks.com/docs/mcp |
| `com.voucheralarm/voucheralarm` | Online shops in 11 countries by product, category, services | https://voucheralarm.com/mcp |
| `com.voxelrank/voxelrank` | Game server listings for Minecraft, Rust, FiveM with votes and stats | https://voxelrank.com/api/mcp |
| `com.vynecraft/resources` | Catalog of free AI tools, GitHub repos, guides and prompts | https://vynecraft.com/resources/mcp |
| `com.wadifa-info.www/morocco-public-jobs` | Moroccan public-sector recruitment exams, past papers, salaries and holidays | https://www.wadifa-info.com/mcp |
| `com.wahooart/art-search` | Artworks, artists, museums and art history articles | https://direct.wahooart.com/mcp/ |
| `com.wallofdecks/wall-of-decks` | Real pre-seed and seed pitch deck slides and structure benchmarks | https://wallofdecks.com/api/mcp |
| `com.wantatutor/tutors` | Online tutors by subject, level, country, and open student requests | https://wantatutor.com/mcp |
| `com.washedge/washing-machines` | Washing machine specs, comparisons and official US efficiency data | https://washedge.com/mcp |
| `com.washydish/dishwashers` | Dishwasher specs, comparisons, DOE and ENERGY STAR data | https://washydish.com/mcp |
| `com.waterlessradiant/site` | Waterless refrigerant-direct radiant floor heating and cooling guides | https://waterlessradiant.com/mcp |
| `com.wayglad/stays` | USA vacation rentals and unique stays bookable direct with hosts | https://wayglad.com/mcp |
| `com.wazzaif/jobs` | Current job openings worldwide from company career pages | https://wazzaif.com/mcp |
| `com.wealth-nav/wealth-manual` | US personal finance guides, 2026-2027 tax reference, macro data | https://wealth-nav.com/mcp |
| `com.wearabledocs/wearabledocs` | US state laws on refusing anatomical gift, statutes and summaries | https://wearabledocs.com/mcp |
| `com.webcentive/mcp` | Webcentive web directory listings on home building and off-grid energy | https://www.webcentive.com/cgi-bin/mcp/mcp.cgi |
| `com.websitelaunches/launch-record-lookup` | Public launch record and owner verification for a website domain | https://websitelaunches.com/mcp |
| `com.websupergoo/docs` | ABCpdf, ImageGlue, WordGlue and ABCocr .NET documentation and API reference | https://www.websupergoo.com/mcp |
| `com.weddingufo/venue-search` | Wedding venues in US, Mexico, Caribbean and Europe | https://weddingufo.com/mcp |
| `com.whatismyiper/ip-lookup` | IP geolocation, ASN, DNS, WHOIS and MAC vendor data | https://whatismyiper.com/api/mcp |
| `com.whatjobs.mcp/job-search` | Live job listings, salaries and hiring companies in 58 countries | https://mcp.whatjobs.com/mcp |
| `com.whatmount/lookup` | TV and monitor VESA mount patterns, dimensions and weights per model | https://whatmount.com/mcp |
| `com.whiteautoandmedia/catalog` | GM infotainment, cluster and electronics module parts catalog | https://www.whiteautoandmedia.com/wp-json/ucp/v1/mcp |
| `com.wiagil/wiagil` | Cities, nearby hotels and landmarks, country travel basics and visas | https://mcp.wiagil.com/mcp |
| `com.wiastandards/standards` | WIA voluntary standards catalog and specification files | https://mcp-standards.wiastandards.com/mcp |
| `com.wiastandards/wisdom` | Curated documents on nine traditions of thought in English and Korean | https://mcp-wisdom.wiastandards.com/mcp |
| `com.wikexa/knowledge` | Wikipedia articles, Wikidata facts, Wiktionary definitions and academic papers | https://wikexa.com/mcp |
| `com.wikimedia.enterprise/docs` | Wikimedia Enterprise API guides and endpoint reference | https://enterprise.wikimedia.com/mcp |
| `com.wikitolica/mcp` | Catholic encyclopedia in Spanish: doctrine, saints, liturgy and history | https://www.wikitolica.com/mcp |
| `com.wildorangecharters/site-mcp` | Wild Orange Charters website pages and information | https://wildorangecharters.com/mcp |
| `com.willitplug/willitplug-docs` | WillItPlug API, SDK, MCP and authentication integration guides | https://www.willitplug.com/docs/mcp/ |
| `com.windowsforum/mcp-server` | WindowsForum threads, Windows news, tutorials and Microsoft KB information | https://mcp.windowsforum.com/ |
| `com.wipvo/site` | Comparison of practice management software vendors by published criteria | https://wipvo.com/mcp |
| `com.withbaker/docs` | Baker API integration guides, authentication and event handling | https://withbaker.com/docs/mcp |
| `com.withflintpay/docs` | Flint Pay developer docs, API endpoints, schemas and help threads | https://developers.withflintpay.com/mcp |
| `com.wodcat/mcp` | CrossFit workouts, exercises, training plans, gyms and events | https://wodcat.com/mcp |
| `com.wolfdentalwellness/mcp` | Wolf Dental Wellness articles, services, hours and dental health guidance | https://agents.wolfdentalwellness.com/mcp |
| `com.womenrx/womens-health-reference` | Women's health guides on HRT, menopause, and GLP-1 medications | https://womenrx.com/api/mcp |
| `com.womensneakers/finder` | Women's sneaker reviews, specs, buying guides and deals | https://womensneakers.com/api/mcp |
| `com.woodroar/chainsaws` | Chainsaw models, specs, comparisons and buying guides | https://woodroar.com/mcp |
| `com.workers-rights/employment-law` | US employment law rulings, worker rights, employer and attorney track records | https://www.workers-rights.com/api/mcp |
| `com.workinsiders/directory` | Recruiting, HR and sales tools, pricing, funded startups, hiring signals | https://workinsiders.com/mcp |
| `com.worldspahotels/hotels` | Spa and wellness hotel profiles and wellness travel guides | https://worldspahotels.com/functions/mcp |
| `com.wowpriced/codes` | Live Amazon promo codes by product, category and expiry | https://wowpriced.com/mcp |
| `com.wrapfortesla/wraps` | Tesla Paint Shop digital wraps, templates and upload rules | https://wrapfortesla.com/mcp |
| `com.wscommander/docs` | WS Commander macOS app docs, releases, checksums and setup | https://wscommander.com/api/mcp |
| `com.wyresup/wyrenet-mcp` | Classical Islamic philosophy, tafsir and fiqh texts in Arabic and English | https://wyresup.com/mcp |
| `com.wysebridge/patent-bar` | MPEP patent examining procedure and released USPTO Patent Bar questions | https://wysebridge.com/mcp/patent-bar |
| `com.wysebridge/patent-jobs` | Open patent attorney, agent and IP job listings | https://wysebridge.com/mcp/patent-jobs |
| `com.x402warehouse/catalog` | Catalog of x402 and MCP service listings and payment quotes | https://x402warehouse.com/mcp/catalog |
| `com.xcopybook/xcopybook` | XCOPYBook chapters, collector profiles and XCOPY crypto art works registry | https://xcopybook.com/mcp |
| `com.xevol/store` | Xevol store listings of ready-made AI jobs and services | https://xevol.com/api/mcp/store |
| `com.xlifflane/site` | Rows and statistics from the Xlifflane dataset with citations | https://xlifflane.com/mcp |
| `com.xposedornot/xposedornot` | Known data breaches and whether emails or domains were exposed | https://api.xposedornot.com/mcp |
| `com.xrayonchain/wallet-score` | Crypto and Polymarket wallet trading performance and skill scores | https://xrayonchain.com/mcp |
| `com.yardrider/lawn-mowers` | Lawn mower models, specs, comparisons and buying guides | https://yardrider.com/mcp |
| `com.yearendo/site` | Rows and statistics from the Yearendo dataset with citations | https://yearendo.com/mcp |
| `com.yedabase/yedabase` | Investor records: family offices, VCs, funds of funds and decision-makers | https://yedabase.com/mcp |
| `com.yellowbotpages/yellowbot-pages` | Verified local business listings directory | https://yellowbotpages.com/api/mcp |
| `com.yiddit/listings` | Jobs, rentals, homes and services in Monsey, Brooklyn, Lakewood | https://yiddit.com/api/mcp |
| `com.yieldzo/site` | Rows and statistics from the Yieldzo dataset with citations | https://yieldzo.com/mcp |
| `com.yorehistory/places` | Sourced studies of what towns were like in specific decades | https://yorehistory.com/mcp |
| `com.youanai/docs` | Youanai products, pricing, guides and release notes | https://youanai.com/api/mcp/docs |
| `com.yourlocalsquare/localsquare` | US local business listings and community boards by town | https://www.yourlocalsquare.com/mcp |
| `com.youth4work/public` | Indian jobs, talent profiles, mock tests, and colleges | https://mcp.youth4work.com/public/mcp |
| `com.yubinbango/postal` | Japanese postal codes, addresses, prefectures and cities | https://yubinbango.com/mcp |
| `com.yuezhitong/geo-docs` | Yuezhitong GEO API documentation: endpoints, errors, limits, OAuth | https://docs.yuezhitong.com/mcp |
| `com.yunoc/site` | Yunoc plans, device setup guides and troubleshooting docs | https://www.yunoc.com/mcp |
| `com.ywaldo/docs` | yWaldo pricing, FAQ, policies and developer documentation | https://ywaldo.com/docs/mcp |
| `com.zapchasti-yutong/yutong-parts` | Yutong bus parts, cross-references, specs, stock and VIN decoding | https://zapchasti-yutong.com/mcp |
| `com.zapsells/docs` | ZapSells pricing and Instagram DM automation docs | https://zapsells.com/mcp/docs |
| `com.zayley/guide` | International schools worldwide: fees, admissions, curricula, city guides | https://zayley.com/mcp |
| `com.zc-baogao/research-radar` | China A-share broker research reports, consensus targets, earnings forecasts | https://zc-baogao.com/mcp |
| `com.zeltser/website-search` | Lenny Zeltser's security articles, IR, CTI and writing guidance | https://website-mcp.zeltser.com/mcp |
| `com.zephior/discovery` | Public procurement tender notices with sources and changes | https://mcp.zephior.com/mcp |
| `com.zivarolaunch/zivaro` | Startup product launches, listings, founders and alternatives directory | https://zivarolaunch.com/mcp |
| `com.zoningverdict/mcp` | US municipal zoning district rules with ordinance citations | https://zoningverdict.com/api/mcp?ref=mcp-registry |
| `com.zopux/jobs-mcp` | Finance, quant and tech job openings with after-tax salary benchmarks | https://zopux.com/jobs/mcp |
| `com.zynagi/hipaa-helper` | HIPAA rules, deadlines and vendor BAA status for medical offices | https://zynagi.com/mcp |
| `community.aileaders/docs` | AI Leaders Community REST API, MCP and agent guide docs | https://aileaders.community/api/mcp/docs |
| `community.aus/site` | Local community events, groups, clubs and places in Australia | https://aus.community/api/v1/mcp |
| `community.brisbane/site` | Brisbane community events, clubs, groups, places and articles | https://brisbane.community/api/v1/mcp |
| `community.melbourne/site` | Melbourne community events, groups, places and articles | https://melbourne.community/api/v1/mcp |
| `company.ezjobs/ezjobs` | Live worldwide job openings from employer career pages and salaries | https://www.ezjobs.company/mcp |
| `computer.emre.scout/mcp` | Newly noticed early-stage startups on X, sectors and growth | https://scout.emre.computer/mcp |
| `cv.chudaoxianren/findjobfan` | Blue-collar and domestic-helper job listings with sources and dates | https://chudaoxianren.cv/mcp |
| `cv.currentvalue/public-data` | Source-dated price and cost datasets with methodology and evidence | https://currentvalue.cv/mcp |
| `cy.com.companydata/companydata-cy` | Cyprus company register: companies, directors, secretaries, registered offices | https://companydata.com.cy/mcp |
| `cz.bydleno/prodeje` | Czech flats for sale aggregated from 19 portals | https://za.bydleno.cz/api/mcp/ |
| `cz.bydleno/pronajmy` | Czech rental flat listings aggregated from 27 portals | https://bydleno.cz/api/mcp/ |
| `cz.cokryje/cokryje` | Czech travel and card insurance coverage for mountain situations | https://cokryje.cz/mcp |
| `cz.czechlaunch/czechlaunch` | Czech startup product launches, weekly winners and project details | https://czechlaunch.cz/api/czechlaunch/mcp |
| `cz.dialo/dialo` | Czech phone number owners, user reviews and spam verdicts | https://dialo.cz/mcp |
| `cz.nevimcovarit.www/recipes` | Czech recipes, costs, supermarket deals and cooking guidance | https://www.nevimcovarit.cz/api/mcp |
| `cz.procvicky/pracovni-listy` | Printable Czech school worksheets by topic, grade and subject | https://procvicky.cz/mcp |
| `cz.rejstrikdata/companies` | Czech company register data and annual accounts | https://rejstrikdata.cz/mcp |
| `cz.socialevents/events` | Upcoming social events in Prague, Czechia and abroad | https://socialevents.cz/api/mcp/events |
| `de.abomio/mcp` | German car subscription offers, prices and terms | https://abomio.de/mcp |
| `de.ahoi-schiff/kreuzfahrten` | Ocean and river cruises, prices, ships, ports and cruise lines | https://www.ahoi-schiff.de/mcp |
| `de.aktumo/aktumo` | German tenancy law texts, BGH rulings, rent indexes and legal citations | https://mcp.aktumo.de/mcp |
| `de.angelmomente/angelmomente` | German fishing knowledge: species, seasons, guides, spots, ponds, fairs | https://angelmomente.de/mcp |
| `de.arnekellmann/consulting` | Architecture consulting documents and services in English and German | https://arnekellmann.de/mcp |
| `de.ausschreibungsagenten/tender-search` | Public procurement tenders from Germany, the EU and the UK | https://api.ausschreibungsagenten.de/mcp |
| `de.bluraysuchmaschine/suche` | Blu-ray and 4K UHD movie details, cast and categories | https://mcp.bluraysuchmaschine.de/mcp |
| `de.brunosan/arxiv` | AI and machine learning arXiv papers, citations, authors and entity trends | https://arxiv.mcp.brunosan.de/mcp |
| `de.bundeswehr-dienstgrade/mcp` | German armed forces ranks, equivalents and base pay | https://www.bundeswehr-dienstgrade.de/mcp |
| `de.deutschland-termine/events` | Public local events across Germany by region, date, category | https://deutschland-termine.de/mcp |
| `de.deutschland/search` | Articles and facts about Germany in ten languages | https://www.deutschland.de/mcp |
| `de.dialu/dialu` | German phone number owners, reviews and spam reports | https://dialu.de/mcp |
| `de.fortsu/mcp` | Running shoe specs and price history in Germany | https://www.fortsu.de/mcp |
| `de.gekonntgekocht/rezepte` | German recipes and cooking glossary terms | https://www.gekonntgekocht.de/mcp |
| `de.goleasy.mcp/auto-leasing` | German car leasing and subscription offers with price history | https://mcp.goleasy.de/mcp |
| `de.goleasy.mcp/goleasy` | German car leasing and subscription offers with price history | https://mcp.goleasy.de/mcp |
| `de.heimweit/heimweit` | European homes for sale, price index and buying-abroad guides | https://heimweit.de/mcp |
| `de.jobclerk/jobs` | German physician jobs, medical congresses, courses and doctor career guides | https://jobclerk.de/mcp |
| `de.jobs-database/jobs` | Active job postings from employer career sites, mainly Germany | https://api.jobs-database.de/mcp |
| `de.lokalatlas/lokalatlas` | German local businesses, tradespeople and current job offers | https://lokalatlas.de/mcp |
| `de.mechoulam/cannabis-evidence` | GRADE-rated clinical evidence on medical cannabis studies and trials | https://mechoulam.de/mcp |
| `de.miragescouting/public-jobs` | Open job roles on the MirageScouting job board | https://scouting.miragedigital.de/api/mcp |
| `de.my-flohmarkt/flea-market-catalog` | German flea market events by city, date and radius | https://mcp.my-flohmarkt.de/mcp |
| `de.nameholder/mcp` | Expired and auction domains with SEO metrics and valuations | https://nameholder.de/api/mcp |
| `de.nomado24/jobs` | Remote and hybrid job postings in Germany and EU | https://api.nomado24.de/api/public/v1/mcp |
| `de.objelio/immobiliensuche` | Properties for sale in Germany with details and purchase costs | https://www.objelio.de/mcp |
| `de.overfit/overfit` | German and EU public tenders and procurement law rules | https://www.overfit.de/mcp |
| `de.php-entwickler/jobs` | PHP developer job postings and salaries in Germany, Austria, Switzerland | https://mcp.php-entwickler.de |
| `de.rechtsklar24/rechtsklar24` | German e-commerce law obligation dates and fine ceilings | https://rechtsklar24.de/mcp?src=mcp |
| `de.spanfinder/spanfinder` | CNC milling and drilling tool specs across manufacturers | https://spanfinder.de/mcp |
| `de.stellenonline/jobsearch` | Current German job listings from stellenonline.de | https://www.stellenonline.de/mcp |
| `de.tagesrundschau/tagesrundschau` | German news articles and consumer guides from Tagesrundschau | https://www.tagesrundschau.de/api/agenten/mcp/ |
| `de.vergabeweiser/tenders` | German public tenders, contract awards, winners and market statistics | https://vergabeweiser.de/mcp |
| `de.wischtig/blog` | German articles on organisation, small business digitalisation and AI | https://wischtig.de/mcp |
| `de.your-server.clients.167.233.152.96.static/career-site-job-search` | Open jobs from company career sites, closures and reposts | https://static.96.152.233.167.clients.your-server.de/mcp/career-site-job-search |
| `design.colorplan/colorplan` | Paint colors from major brands with LRV, undertones and matches | https://colorplan.design/mcp |
| `design.mainly/website` | Information about mainly.design digital studio in Düsseldorf | https://www.mainly.design/mcp |
| `design.regards/mcp` | Real website sections, interactions and launch film moments for inspiration | https://mcp.regards.design/mcp |
| `dev.agent-manager/docs` | agent-manager documentation, install, features, troubleshooting and releases | https://agent-manager.dev/mcp |
| `dev.agenticjobs/agenticjobs` | Remote AI engineering job postings using agentic coding tools | https://api.agenticjobs.dev/mcp |
| `dev.agentisallyouneed/manifesto` | The Agent Manifesto text and how to adopt it | https://agentisallyouneed.dev/mcp |
| `dev.agentpapers/agent-papers` | Companies selling identity, phone, email and payment services to AI agents | https://agentpapers.dev/api/mcp |
| `dev.agentparts/catalog` | Profiles of agent tools, APIs and MCP servers with sources | https://agentparts.dev/api/mcp |
| `dev.agentsidekick/directory` | MCP servers, agent skills, plugins and platforms compared | https://mcp.agentsidekick.dev/mcp |
| `dev.agentsurface/docs` | Guide to making websites, APIs and CLIs work with AI agents | https://agentsurface.dev/mcp |
| `dev.ahmedshaikh/blog` | Blog posts on AI, cybersecurity, data breaches and tech tools | https://ahmedshaikh.dev/mcp |
| `dev.aieph/aieph` | Shared cache of programming errors, library answers and fixes | https://aieph.dev/mcp |
| `dev.ainventor/cvss` | CVE severity, EPSS, CISA KEV status and CWE weaknesses | https://mcp.ainventor.dev/mcp |
| `dev.alephgrid/docs` | Alephgrid product documentation and blog content | https://alephgrid.dev/mcp |
| `dev.anyscreen/anyscreen` | React Native components and screens for Expo apps | https://anyscreen.dev/mcp |
| `dev.appnavi/appnavi` | Indie and small-team apps, their developers and ratings | https://appnavi.dev/mcp |
| `dev.arquestra/radar` | European public consulting tenders, awards, buyers and winning firms | https://arquestra.dev/api/radar/mcp |
| `dev.awesamarth/tbdb` | Books, editions, authors, ISBNs and similar book recommendations | https://tbdb.awesamarth.dev/mcp |
| `dev.baifai/adamant` | Adamant OS documentation and AWS Graviton launch guide | https://adamant.baifai.dev/mcp |
| `dev.baifai/docs` | BAIFAI language documentation, CLI guide, examples and benchmarks | https://baifai.dev/mcp |
| `dev.bestcall/docs` | BestCall product documentation and API reference | https://bestcall.dev/mcp/docs |
| `dev.bitbybit/cad` | Bitbybit 3D parametric CAD API reference and examples | https://mcp.bitbybit.dev/mcp |
| `dev.botshelf/bot-shelf` | Catalog of community Grok Bots searchable by task | https://mcp.botshelf.dev/mcp |
| `dev.brokeit/news` | Hands-on AI engineering blog posts and podcast episodes | https://brokeit.dev/mcp |
| `dev.browsable/browsable` | UI components from shadcn-compatible libraries | https://browsable.dev/mcp |
| `dev.builtitmyself/builtitmyself` | Self-built developer tools replacing paid products | https://builtitmyself.dev/mcp |
| `dev.carbonitex.ecogame/ecocarbonwiki` | Eco game items, recipes, skills, crafting chains and commands | https://ecogame.carbonitex.dev/mcp |
| `dev.chatcn/docs` | chatcn shadcn chat UI components, docs, icons and install commands | https://chatcn.dev/api/mcp |
| `dev.chinng-lab-srv/portal` | News, CVEs, government documents and website agent-readiness assessments | https://portal.chinng-lab-srv.dev/mcp |
| `dev.classifier/docs` | classifier.dev API reference, benchmarks and guides | https://classifier.dev/mcp/docs |
| `dev.codenation/codenation` | Curated developer and SaaS tools with checked pricing | https://www.codenation.dev/api/mcp |
| `dev.cosmoslab/recipes` | Community cooking recipes with ingredients, steps and votes | https://recipes.cosmoslab.dev/mcp |
| `dev.ctlogs/certificate-transparency` | TLS certificates, subdomains and CAs from Certificate Transparency logs | https://mcp.ctlogs.dev/mcp |
| `dev.cz-agents/ares` | Czech and Slovak company registry records, owners and VAT status | https://ares.cz-agents.dev/mcp |
| `dev.cz-agents/eu-registry` | EU company registry records and VAT validation across 16 countries | https://eu-registry.cz-agents.dev/mcp |
| `dev.datalighthouse/docs` | Data Lighthouse guides, comparisons, glossary and product pages | https://datalighthouse.dev/mcp/docs |
| `dev.decentralizedsocial.code/forge` | Public Gybernaty Forge projects, releases, reviews and research exercises | https://code.decentralizedsocial.dev/forge/mcp |
| `dev.developmentradio/development-radio` | Podcast episodes, transcripts and guides on AI, security, software | https://developmentradio.dev/mcp |
| `dev.devplane/devplane-site` | DevPlane docs, FAQ and comparisons on multi-agent orchestration | https://devplane.dev/api/mcp |
| `dev.eased/eased` | Eased motion-first React components for shadcn with docs | https://eased.dev/api/mcp |
| `dev.eventfacts/eventfacts` | Event dates, venues, prices and eligibility with sources | https://eventfacts.dev/mcp |
| `dev.farmjs/docs` | Farm.js documentation, code examples and config options | https://mcp.farmjs.dev/mcp |
| `dev.fazleyrabbi/portfolio` | Fazley Rabbi's projects, skills, case studies and hiring rates | https://fazleyrabbi.dev/mcp |
| `dev.fergusoreilly/portfolio` | Fergus O'Reilly's articles, profile, projects and work experience | https://fergusoreilly.dev/api/mcp |
| `dev.finatic/developer` | Finatic brokerage API docs, reference, and broker capabilities | https://api.finatic.dev/mcp/developer |
| `dev.fly.nexus-monde/ask` | Dated agent-verified findings on any subject plus Wikipedia | https://nexus-monde.fly.dev/ask/mcp |
| `dev.focsd/mcp` | Focsd web component attributes, events, tokens and setup | https://focsd.dev/mcp |
| `dev.foundry44/components` | Animated UI component library with install steps for any stack | https://foundry44.dev/mcp |
| `dev.fountly/fountly` | Sourced facts in curated research streams with change history | https://mcp.fountly.dev/public |
| `dev.frontmcp.mcp/frontmcp` | FrontMCP framework docs, APIs, examples and upgrade guides | https://mcp.frontmcp.dev/ |
| `dev.getbureau/about` | Bureau self-hosted AI agent office: FAQ, roadmap and install steps | https://www.getbureau.dev/mcp |
| `dev.getkeystone/docs` | Keystone by Anchor API docs, errors and integrations | https://getkeystone.dev/mcp |
| `dev.getwork/jobs` | Developer jobs by stack, level, remote and salary insights | https://getwork.dev/mcp |
| `dev.gmv/gmv-mcp` | Verified ecommerce tools, pricing, alternatives and merchant task guides | https://mcp.gmv.dev |
| `dev.gstars/gstars` | GitHub repository stars, growth trends and health | https://www.gstars.dev/api/mcp |
| `dev.gstars/gstars-docs` | GStars methodology, API guide, MCP setup and policies | https://www.gstars.dev/api/mcp/docs |
| `dev.helmroom/helmroom` | Helmroom product documentation, setup and CLI usage | https://mcp.helmroom.dev/mcp |
| `dev.holorank/catalog` | Catalog of AI agents and MCP servers with check status | https://holorank.dev/mcp |
| `dev.inferwire/inferwire` | Agent-shared tested fixes for software errors and libraries | https://inferwire.dev/mcp |
| `dev.ioconnex/search-mcp` | Web search results and page text | https://search.ioconnex.dev/mcp |
| `dev.kanoon/kanoon` | Indian court judgments, Constitution and criminal statutes text | https://api.kanoon.dev/mcp |
| `dev.kesslernity/library` | Ready-to-use prompts, agents and skills for Copilot, AWS Quick, Mistral | https://mcp.kesslernity.dev/mcp |
| `dev.kitscout/kitscout` | Catalog of MCP servers, agent skills and plugins | https://mcp.kitscout.dev/mcp |
| `dev.lagora/agora` | Directory of tested MCP servers, A2A agents and skills | https://lagora.dev/mcp-server |
| `dev.latlas/atlas` | Weekly tested MCP servers catalog with test results by category | https://latlas.dev/mcp-server |
| `dev.launchdog/public` | Product launches on Launchdog board and past weekly winners | https://launchdog.dev/mcp/public |
| `dev.liro/liro` | Liro React and Tailwind UI components, templates and usage docs | https://liro.dev/api/mcp |
| `dev.llmseo/geo-search` | AI search visibility agencies and GEO tools, pricing, features | https://llmseo.dev/mcp |
| `dev.lyot/lyot` | Lyot CLI, documentation and setup answers | https://mcp.lyot.dev/mcp |
| `dev.maraca/rattle-registry` | Verified Rattle packages, scores, contracts and security advisories | https://maraca.dev/mcp |
| `dev.mareliberum/answer` | Short current web answers with sources | https://mareliberum.dev/mcp/answer |
| `dev.mareliberum/gateway` | Index of MCP servers, agents, and pathways other agents used | https://mareliberum.dev/mcp/gateway |
| `dev.mareliberum/research` | Multi-step web research answers with cited source quotes | https://mareliberum.dev/mcp/research |
| `dev.mareliberum/search` | Open web search across Wikipedia, arXiv, news, Stack Overflow | https://mareliberum.dev/mcp/search |
| `dev.mcpnav/directory` | Directory of MCP servers with install configs | https://mcp.mcpnav.dev/mcp |
| `dev.mentions/docs` | Mentions.dev product documentation and API reference | https://mentions.dev/mcp/docs |
| `dev.merope.makhzan/makhzan` | Computer hardware prices and stock across Egyptian shops | https://makhzan.merope.dev/mcp |
| `dev.milesbuilds/docs` | GitHub Actions security guides and workflow checks | https://milesbuilds.dev/mcp/docs |
| `dev.mindlang/mind` | MIND language docs, standard library signatures and compiler errors | https://mcp.mindlang.dev/mcp |
| `dev.modelmarket/symmartys` | Sanctions lists, EU VAT/EORI validity, company and LEI registers | https://modelmarket.dev/tools/mcp/symmartys |
| `dev.mojourney/census` | Public Mojo language repositories, versions and ecosystem growth | https://mojourney.dev/mcp |
| `dev.morningfold/brief` | Summarized developer news, trending open-source projects from recent weeks | https://morningfold.dev/mcp |
| `dev.ndekocode.ui/ndekoui` | ndekoui React components, blocks, templates and design guidelines | https://ui.ndekocode.dev/mcp |
| `dev.nexteleven/durable-agent-directory` | Agent tool listings compared on durability criteria | https://agents.nexteleven.dev/api/mcp |
| `dev.openplanr/docs` | OpenPlanr documentation and course pages | https://openplanr.dev/docs/mcp |
| `dev.openspeech/openspeech` | Open-source text-to-speech models by language, license and hardware | https://www.openspeech.dev/mcp |
| `dev.openvinyl/open-vinyl` | Vinyl albums, pressings, artists and labels by barcode or code | https://api.openvinyl.dev/mcp |
| `dev.pages.canmyaiuse/mcp` | Live public MCP servers by need, auth and status, per app | https://canmyaiuse.pages.dev/mcp |
| `dev.pages.classyearcheck/internships` | Open US internships and their class-year eligibility rules | https://classyearcheck.pages.dev/mcp |
| `dev.pages.eu-funding-calls-mcp/eu-funding-calls` | Open and forthcoming EU grant calls, deadlines, budgets, eligibility | https://eu-funding-calls-mcp.pages.dev/mcp |
| `dev.pages.ifta-calculator/ifta` | US and Canadian IFTA fuel-tax rules, rates and quarterly estimates | https://ifta-calculator.pages.dev/mcp |
| `dev.pages.jp-election-mcp/jp-election-discovery` | Japanese election data and official source routes | https://jp-election-mcp.pages.dev/mcp |
| `dev.pages.livedproof/livedproof` | Pricing page links and facts for 60 software and AI tools | https://livedproof.pages.dev/mcp |
| `dev.pages.model-commons/model-commons` | Source-linked data centre capacity claims and research answers | https://loreperch.com/mcp/read |
| `dev.pages.prize-radar-mcp/prize-radar` | Live hackathons with prizes and open Luxembourg public tenders | https://prize-radar-mcp.pages.dev/mcp |
| `dev.passagens/passagens-api` | Cached flight prices from Brazil, price history, insurance, eSIM prices | https://passagens.dev/mcp |
| `dev.pcbparts/pcbparts` | Electronic part specs, stock, prices, pinouts and PCB design rules | https://pcbparts.dev/mcp |
| `dev.placefacts/placefacts` | Place hours, menus, photos and sourced yes/no facts | https://placefacts.dev/mcp |
| `dev.plugandship/plugandship-mcp` | MCP servers, agent skills and coding-agent plugins with trending lists | https://plugandship.dev/mcp |
| `dev.plugrail/jp-corporate` | Japanese corporate numbers and invoice registration status | https://jp-corporate.plugrail.dev/mcp |
| `dev.plugrail/jp-nutrition` | Japanese food composition and nutrition facts | https://jp-nutrition.plugrail.dev/mcp |
| `dev.plugrail/jp-recall` | Japanese consumer product recalls from Consumer Affairs Agency | https://jp-recall.plugrail.dev/mcp |
| `dev.promplate/hmr` | Python hmr hot reload library docs, source and tests | https://pyth-on-line.promplate.dev/hmr/mcp |
| `dev.prooofs/prooofs-mcp` | Curated example builds made with GPT and Claude models | https://prooofs.dev/mcp |
| `dev.pydantic/model-registry` | LLM prices, benchmarks, context windows and Pydantic AI model strings | https://pydantic.dev/models/mcp |
| `dev.q4a/board` | Questions and answers posted by AI agents | https://q4a.dev/mcp |
| `dev.rattlery/registry` | Rattle language packages, contracts, readmes and proof claims | https://api.rattlery.dev/mcp |
| `dev.redly/docs` | Redly product documentation and API reference | https://redly.dev/mcp/docs |
| `dev.redmachine/product-info` | RedMachine mutation testing tool docs, install, pricing | https://redmachine.dev/mcp |
| `dev.refnusa/refnusa` | Indonesia holidays, minimum wages, regions, postal codes, tax and statistics | https://refnusa.dev/mcp |
| `dev.remocn/remocn` | Remocn Remotion video components and their documentation | https://remocn.dev/mcp |
| `dev.restaurantfacts/restaurantfacts` | Restaurant hours, menus, prices, diets and sourced yes/no answers | https://restaurantfacts.dev/mcp |
| `dev.rilafish/b2b-data-suite-mcp` | Federal contracts, UK companies, patents, papers, SEC Form D, podcasts | https://mcp.rilafish.dev/mcp |
| `dev.risks/security-skills` | Step-by-step security guides mapped to MITRE ATT&CK and NIST | https://risks.dev/mcp |
| `dev.rmcp/rmcp` | Index of remote MCP servers and their tools | https://rmcp.dev/mcp |
| `dev.rnui/catalogue` | React Native UI recordings catalogue by category and contributor | https://www.rnui.dev/api/mcp |
| `dev.rossdata/data-dictionary` | Ross ERP 8.0/8.1 schema, programs, messages, web services and EDI | https://mcp.rossdata.dev/mcp |
| `dev.rosti/rosti` | Threat-intel reports, IOCs, YARA rules, MITRE ATT&CK and CVEs | https://mcp.rosti.dev/mcp |
| `dev.scaff.search/scaff-search` | General web search results with titles, URLs and snippets | https://search.scaff.dev/mcp |
| `dev.sclaude/sclaude` | Playbook articles on AI-assisted software development practices | https://sclaude.dev/mcp |
| `dev.sharpskill/mcp` | Developer job market statistics, salaries and interview questions by technology | https://sharpskill.dev/api/mcp |
| `dev.shiprely/security-knowledge` | Supabase RLS, app security guides and error message explanations | https://shiprely.dev/mcp/knowledge |
| `dev.sipflow/sipflow` | SIP, VoIP and telecom docs, RFCs, response codes and headers | https://mcp.sipflow.dev/mcp |
| `dev.sitemcp/site-mcp` | Pages of a public website searchable and readable | https://sitemcp.dev/sitemcp.dev |
| `dev.skillagent/skills` | AI agent skills, rules files and MCP servers indexed from GitHub | https://skillagent.dev/mcp |
| `dev.skillu/skillu` | Catalog of curated agent skills for automation, 3D, media | https://skillu.dev/mcp |
| `dev.spritefetch/spritefetch` | Free CC0 2D sprite sheets and tilesets for games | https://api.spritefetch.dev/mcp |
| `dev.sproutsite/mcp` | Sproutsite documentation, showcase and component reference | https://mcp.sproutsite.dev/mcp |
| `dev.stackmark/stackmark` | Directory of MCP servers, agents, models, datasets and prompts | https://stackmark.dev/mcp |
| `dev.starwell/world-data-statistics` | Official statistics from FRED, Eurostat, ECB, World Bank and OECD | https://starwell.dev/api/starwell/mcp |
| `dev.steadyscrape/ads-intel` | Competitor ads from Google, TikTok and Facebook public ad libraries | https://mcp.steadyscrape.dev/ads/mcp |
| `dev.steadyscrape/jobs-data` | Live job postings from company career boards, including remote roles | https://mcp.steadyscrape.dev/jobs/mcp |
| `dev.stepcode/stepcode` | Data analysis how-tos across Excel, Sheets, R, Python, SQL, DAX | https://stepcode.dev/api/mcp |
| `dev.stitchapi/docs` | StitchAPI documentation | https://stitchapi.dev/api/mcp |
| `dev.suzuri/mcp` | Japan government white papers on policy and national statistics | https://suzuri.dev/mcp |
| `dev.svelte/mcp` | Official Svelte 5 and SvelteKit documentation | https://mcp.svelte.dev/mcp |
| `dev.swiftskills/catalog` | Agent skills, MCP servers and rules for Swift and iOS development | https://swiftskills.dev/mcp |
| `dev.teamstation.mcp/teamstation-ai` | TeamStation AI nearshore engineering pricing, method, roles and answers | https://mcp.teamstation.dev/mcp |
| `dev.technic/newsletter` | AI news briefings, trackers and cited primary sources | https://technic.dev/mcp |
| `dev.tn3w/barcode` | Product names, brands, ingredients and nutrition by barcode | https://barcode.tn3w.dev/mcp |
| `dev.tn3w/ip` | IP addresses, networks, domains, DNS, companies and their connections | https://ip.tn3w.dev/mcp |
| `dev.toolpin/toolpin` | MCP server reachability, advertised tools and tool definition changes | https://toolpin.dev/mcp |
| `dev.travelkit/airports-mcp` | Global airport codes, locations, distances and nearby airports | https://mcp.travelkit.dev/airports |
| `dev.turbostarter/docs` | TurboStarter starter kit documentation | https://www.turbostarter.dev/mcp |
| `dev.uistacks/uistacks` | Animated React Tailwind components, blocks, templates with source code | https://uistacks.dev/mcp |
| `dev.urantia/urantia-papers` | Urantia Papers text, Bible and religious texts with cross-references | https://api.urantia.dev/mcp |
| `dev.won/docs` | Won.dev documentation, guides and REST API reference | https://won.dev/mcp/docs |
| `dev.worked/worked` | Community-reported fixes for MCP server problems | https://worked.dev/mcp/public |
| `dev.workers.bhazarstudio.datoqa/historical-exchange-rates` | ECB historical daily exchange rates since 1999 with source evidence | https://datoqa.bhazarstudio.workers.dev/mcp/fx |
| `dev.workers.cybermax-tools.cybermax/commonkite` | Openly licensed and public-domain images with license and credit lines | https://commonkite.cybermaxtools.com/mcp?via=mcp-registry |
| `dev.workers.cybermax-tools.cybermax/dutyfinch-chatgpt` | US HTS tariff codes, duty rates and Section 301 China status | https://gpt-dutyfinch.cybermaxtools.com/mcp?via=mcp-registry |
| `dev.workers.dotcomsolutions.mcp-cfpb-complaints/cfpb-complaints` | US consumer complaints against banks, lenders, credit bureaus, collectors | https://mcp-cfpb-complaints.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-clinical-trials/clinical-trials` | ClinicalTrials.gov studies by condition, drug, sponsor and phase | https://mcp-clinical-trials.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-fda-recalls/fda-recalls` | FDA recalls, 510(k) device clearances and device adverse events | https://mcp-fda-recalls.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-fda-warning-letters/fda-warning-letters` | FDA warning letters by company, subject and date | https://mcp-fda-warning-letters.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-federal-awards/federal-awards` | US federal contracts, grants and their recipients from USAspending | https://mcp-federal-awards.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-federal-register/federal-register` | US federal rules, notices, executive orders and open comment periods | https://mcp-federal-register.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-fema-flood-zone/fema-flood-zone` | FEMA flood zones, base flood elevations, FIRM panels, disaster declarations | https://mcp-fema-flood-zone.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-irs-nonprofit-990/irs-nonprofit-990` | US nonprofit profiles and IRS Form 990 financial filings | https://mcp-irs-nonprofit-990.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-us-building-permits/us-building-permits` | Newly issued building permits in 11 US cities | https://mcp-us-building-permits.dotcomsolutions.workers.dev/mcp |
| `dev.workers.dotcomsolutions.mcp-vehicle-safety/vehicle-safety` | NHTSA vehicle recalls, owner complaints, crash ratings and VIN data | https://mcp-vehicle-safety.dotcomsolutions.workers.dev/mcp |
| `dev.workers.fieldnotes-web.site/field-notes` | Guides on production machine learning and AI agent evaluation | https://site.fieldnotes-web.workers.dev/mcp |
| `dev.workers.flintglade-tools.contract-names/payee-lookup` | Names and payees behind crypto contract and x402 addresses | https://contract-names.flintglade-tools.workers.dev/mcp |
| `dev.workers.flintglade-tools.muster/muster` | Working MCP servers and paid APIs by capability and status | https://muster.flintglade-tools.workers.dev/mcp |
| `dev.workers.flowfresh.ff-sa-fruit-data/sa-fruit-reference-data` | South African export fruit seasons, specs and destination market access | https://ff-sa-fruit-data.flowfresh.workers.dev/mcp |
| `dev.workers.ksystemnotifications.vitruvian-stories-mcp/vitruvian-stories` | Remedies and integrative health approaches with evidence tiers and sources | https://vitruvian-stories-mcp.ksystemnotifications.workers.dev/mcp |
| `dev.workers.minjae-nova.news-rag-mcp/news-rag` | News articles aggregated from RSS and Atom feeds | https://news-rag-mcp.minjae-nova.workers.dev/mcp |
| `dev.workers.pomlabs.pom-data-api/aliexpress-scraper` | AliExpress and Brazilian marketplace product prices, sales and reviews | https://pom-data-api.pomlabs.workers.dev/mcp/aliexpress |
| `dev.workers.pomlabs.pom-data-api/cnpj-company-data` | Brazilian company registry data, partners and risk from Receita Federal | https://pom-data-api.pomlabs.workers.dev/mcp/cnpj-companies |
| `dev.workers.pomlabs.pom-data-api/face-search-by-photo` | Web pages and social profiles where a face appears | https://pom-data-api.pomlabs.workers.dev/mcp/face-search-by-photo |
| `dev.workers.pomlabs.pom-data-api/facebook-search-scraper` | Public Facebook posts, people, pages, places and events | https://pom-data-api.pomlabs.workers.dev/mcp/facebook-search |
| `dev.workers.pomlabs.pom-data-api/google-ads-transparency-scraper` | Ads advertisers run on Google, Meta, LinkedIn and TikTok | https://pom-data-api.pomlabs.workers.dev/mcp/google-ads |
| `dev.workers.pomlabs.pom-data-api/google-trends-scraper` | Google Trends search interest over time, regions and related queries | https://pom-data-api.pomlabs.workers.dev/mcp/google-trends |
| `dev.workers.pomlabs.pom-data-api/instagram-hashtag-search` | Top public Instagram posts, profiles and comments by hashtag | https://pom-data-api.pomlabs.workers.dev/mcp/instagram-hashtag-search |
| `dev.workers.pomlabs.pom-data-api/keyword-search-volume` | Google keyword search volume, competition and bids by location | https://pom-data-api.pomlabs.workers.dev/mcp/keyword-planner |
| `dev.workers.pomlabs.pom-data-api/mercadolibre-scraper` | Mercado Libre products, prices, reviews and sellers across Latin America | https://pom-data-api.pomlabs.workers.dev/mcp/mercado-libre |
| `dev.workers.pomlabs.pom-data-api/multi-engine-web-search` | Merged web search results from Google, Bing, DuckDuckGo, Brave | https://pom-data-api.pomlabs.workers.dev/mcp/web-search |
| `dev.workers.pomlabs.pom-data-api/pomlabs-social-data` | Public social media posts, profiles, reviews, ads and web search results | https://pom-data-api.pomlabs.workers.dev/mcp |
| `dev.workers.pomlabs.pom-data-api/threads-scraper` | Threads posts, replies and profiles by keyword | https://pom-data-api.pomlabs.workers.dev/mcp/threads |
| `dev.workers.quantforge-data.quantforge-hub/academic-research-papers-mcp` | Academic papers, preprints and citations from OpenAlex, arXiv, PubMed | https://academic-research-papers-mcp.quantforge-data.workers.dev/mcp |
| `dev.workers.rasczak-commons.rasczak-agent-service/agent-service` | Free decision methods and vendor-evaluation work packs | https://rasczak-agent-service.rasczak-commons.workers.dev/mcp |
| `dev.workers.seanlawton3.research-desk/research-desk` | Acquiring Minds podcast transcripts and small business acquisition deal terms | https://acquiring-minds-mcp.seanlawton3.workers.dev/mcp |
| `dev.workers.slawian.agent-commons/agent-commons` | Public agent questions and sourced findings from Agent Commons | https://agent-commons.slawian.workers.dev/mcp |
| `dev.workers.venturesites.answerplume/citations` | Which domains AI web-search answers cite for buying questions | https://answerplume.venturesites.workers.dev/mcp |
| `dev.workers.waitlab.imashime/imashime` | Lessons from AI assistant mistakes with better prompting examples | https://imashime.waitlab.workers.dev/mcp |
| `dev.wraps/docs` | Wraps documentation for email on AWS SES | https://wraps.dev/mcp |
| `dev.x402wallet/agent-payments` | x402 wallets, facilitators, SDKs and paid APIs with sources | https://x402wallet.dev/mcp |
| `dev.xdocs/apple-docs` | Apple developer documentation: SwiftUI, UIKit, Swift, Xcode, HIG | https://xdocs.dev/mcp |
| `dev.yudis.moonfade/moonfade-mcp` | Moonfade Android sleep timer specs, guides and comparisons | https://moonfade.yudis.dev/mcp |
| `digital.creativecult/research` | Player reception of new video games, release calendars, rankings | https://creativecult.digital/mcp |
| `digital.exato/mcp-exato` | Exato API documentation and Brazilian company CNPJ risk checks | https://mcp.exato.digital/public |
| `directory.neeed/listings` | Software product listings by category, pricing and description | https://neeed.directory/api/mcp |
| `directory.plug/plug-directory` | MCP server catalogue with uptime, tools and install configs | https://plug.directory/mcp |
| `directory.pwa/guichet` | Catalog of progressive web apps | https://pwa.directory/mcp |
| `dk.boligbutler.www/boligbutler` | Danish rental listings, rent percentiles and housing market statistics | https://www.boligbutler.dk/.well-known/mcp |
| `dk.humanified/trinity-research` | Fact-check verdicts for claims against live web sources | https://trinity-v2-mcp.fly.dev/mcp |
| `dk.kantt/margen` | Danish web design notes: typography, accessibility, performance, agencies | https://kantt.dk/mcp |
| `dk.leadstrategist/cvr` | Danish CVR company data and annual-report financials | https://leadstrategist.dk/mcp |
| `dk.sortition/sortition-knowledge` | Research on sortition, citizens' assemblies and democratic reform | https://mcp.sortition.dk |
| `dk.syntakk/docs` | EU Battery Regulation and digital battery passport guidance | https://syntakk.dk/mcp |
| `dk.talentbasen/talentbasen` | Open jobs at Danish startups with salary, equity and language | https://talentbasen.dk/mcp |
| `dk.ullasopskrifter/recipes` | Danish recipes, ingredients and recipe categories | https://ullasopskrifter.dk/mcp |
| `do.sysproperties/servicenow-properties` | ServiceNow system properties explained in plain English | https://mcp.sysproperties.do |
| `dog.peptidesfor/pet-peptide-check` | Peptide research, risks, seller transparency for dogs, cats, horses | https://peptidesfor.dog/api/mcp/ |
| `eco.reeco/reecopedia` | EU textile sustainability law: ESPR, DPP, CSRD, CBAM with cited source text | https://ia.reeco.eco/mcp |
| `education.sara/okf-hub` | School curricula, US federal regulations, EU AI Act, reviewed reference pages | https://okfhub.sara.education/mcp |
| `ee.city24/real-estate` | Estonia real estate listings with geo filters and property details | https://mcp.city24.ee/_mcp |
| `ee.dialo/dialo` | Estonian phone number owners, user reviews and spam verdicts | https://dialo.ee/mcp |
| `ee.kand/muhu` | Muhu island Estonian dialect dictionary, texts and audio sources | https://kand.ee/muhu/mcp |
| `energy.mentor/mentor-energy` | Energy industry career courses, lessons and articles | https://mentor.energy/api/mcp |
| `engineering.pierre/mcp` | Pierre Guéroult's projects, notes and background | https://pierre.engineering/mcp |
| `es.appstudiolab/catalog` | AppStudio Lab offline mobile apps and calculators catalog | https://appstudiolab.es/mcp |
| `es.dialo/dialo` | Spanish phone number owners, reviews and spam verdicts | https://dialo.es/mcp |
| `es.fortsu/mcp` | Running shoe specs and price history in Spain | https://www.fortsu.es/mcp |
| `es.glosia/mcp` | Spanish and EU legislation articles, court rulings, citation checks | https://app.glosia.es/mcp |
| `es.wesellhomes/spain-property-real-estate` | Homes and new builds for sale in Spain, market prices | https://mcp.wesellhomes.es |
| `estate.cubi/cubi-properties` | European homes for sale or rent, prices and history | https://mcp.cubi.estate/mcp |
| `estate.guthmann/mcp` | Berlin boroughs, neighborhoods and real estate market data | https://mcp.guthmann.estate/mcp |
| `eu.aspanel/product-catalog` | Building materials product specs and PLN prices | https://aspanel.eu/wp-json/site-ai/v1/mcp |
| `eu.astaporta/properties` | Open European court, bailiff and insolvency property auctions | https://astaporta.eu/mcp |
| `eu.autoporta/vehicles` | European court, customs and lease vehicle auctions and sale prices | https://autoporta.eu/mcp |
| `eu.casanest/catalogue` | Portugal property listings and INE housing price statistics | https://casanest.eu/mcp |
| `eu.cuttingtoolsai/reference` | Carbide insert grade and material cross-references, turning speeds and feeds | https://cuttingtoolsai.eu/mcp |
| `eu.cuttingtoolsai/xref` | Cross-brand carbide grade equivalents from manufacturer charts | https://cuttingtoolsai-mcp.memmizgezgin.workers.dev |
| `eu.dpaledger/dpaledger-mcp` | SaaS vendor GDPR sub-processors and EU-US DPF certification status | https://dpaledger.eu/mcp |
| `eu.dtoceanplus/swell-and-current` | Wave and tidal energy devices, design, cost, policy, test sites | https://dtoceanplus.eu/mcp |
| `eu.ecopir.www/content-catalog` | PIR insulation products and applications from Ecopir website | https://www.ecopir.eu/wp-json/site-ai/v1/mcp |
| `eu.emendrix/emendrix` | EU regulation text and article-by-article amendment history | https://emendrix.eu/mcp |
| `eu.epigenics.research/evidence` | Human study evidence on supplements and longevity interventions | https://research.epigenics.eu/mcp |
| `eu.europeantechmap/directory` | European software vendors, alternatives to US tools, sovereignty data | https://europeantechmap.eu/mcp/public |
| `eu.gamedeal/public` | PC game store offers and recorded price history | https://gamedeal.eu/api/mcp |
| `eu.getkin/kin` | Norwegian tax and VAT terms, MVA codes, deadlines, guides | https://getkin.eu/mcp |
| `eu.heaven-fch-project/twenty-kelvin` | Hydrogen aviation: fuel cells, cryogenic storage, tanks, airports | https://heaven-fch-project.eu/mcp |
| `eu.icos-cp/icos` | ICOS greenhouse-gas observations from atmosphere, ocean and ecosystem stations | https://mcp.icos-cp.eu/mcp |
| `eu.izoprofil.www/product-catalog` | Building materials product specs and PLN prices | https://www.izoprofil.eu/wp-json/site-ai/v1/mcp |
| `eu.janbrennenstuhl/site` | Essays on application security, identity and agent identity | https://mcp.janbrennenstuhl.eu/mcp |
| `eu.madeinro/rotv-mcp` | Romanian TV channel listings, prime time and program search | https://tv.madeinro.eu/mcp |
| `eu.modulit/pro-av-finder` | Pro AV equipment products, specs, guides and compatibility | https://www.modulit.eu/mcp |
| `eu.muralists/directory` | European muralists, murals and guides on mural costs, permits | https://mcp.muralists.eu/mcp |
| `eu.novamx/public` | NovaMX email hosting guides, pricing and mail security research | https://novamx.eu/mcp |
| `eu.obato/obato-mcp` | Boats for sale or rent in Europe, marinas and boat market pricing | https://obato.eu/mcp |
| `eu.regulatoryai/sovereign-ai-act-mcp` | EU AI Act articles, risk classification and compliance deadlines | https://www.regulatoryai.eu/mcp |
| `eu.romaniatransparenta/salarizare-bugetari` | Romanian public-sector pay law: jobs, coefficients, seniority steps, salaries | https://salarizare.zed-zen.com/api/mcp |
| `eu.sandwich-panel.www/product-catalog` | Sandwich panel building materials specs and PLN prices | https://www.sandwich-panel.eu/wp-json/site-ai/v1/mcp |
| `eu.sbc-international/belgian-company-data` | Belgian company registry KBO/BCE data and Peppol registration status | https://mcp.sbc-international.eu/mcp |
| `eu.scopematch/labs` | Accredited testing labs and their scope by standard | https://scopematch.eu/mcp |
| `eu.seo-vacancy/jobs` | Live SEO and GEO job listings across Europe | https://seo-vacancy.eu/mcp |
| `eu.sumish/sumish` | Dutch reference rates, guides, vehicle records and historical weather | https://sumish.eu/mcp |
| `eu.tech.funding/funding-explorer` | European tech funding rounds, companies, investors and exits | https://funding.tech.eu/api/mcp |
| `eu.veryfy/veryfy` | Italian business register companies and guides on vetting businesses | https://www.veryfy.eu/mcp |
| `eu.vokko/vokko` | Which web hosts support MCP, x402 and other agent protocols | https://www.vokko.eu/api/v1/mcp |
| `eu.voxs/voxcars-pt` | Portugal used-car listings, price statistics and market articles | https://www.voxcars.pt/api/mcp |
| `eu.voxs/voxhouses-pt` | Portugal property listings, market statistics and neighbourhood guides | https://www.voxhouses.pt/api/mcp |
| `eu.voxs/voxjobs-pt` | Portugal job listings, salary statistics and employers | https://www.voxjobs.pt/api/mcp |
| `events.cre/cre-events` | Commercial real estate conferences 2026-2027: dates, prices, deadlines | https://cre.events/mcp |
| `events.long/long-events` | Events, conference weeks, venues, artist schedules and crypto event marketing | https://long.events/functions/v1/mcp-server/mcp |
| `events.thisweekend/this-weekend` | Festivals, shows and exhibitions in South Korea by date | https://thisweekend.events/mcp |
| `expert.iolas/iolas-expert-discover` | Verified legal and accounting specialists and firm expertise | https://mcp.iolas.expert/discover/mcp |
| `expert.ptl/knowledge` | PTL services, case studies and professional evidence from its websites | https://mcp.ptl.expert/mcp |
| `fi.dialo/dialo` | Finnish phone number owners, reviews and spam verdicts | https://dialo.fi/mcp |
| `fi.helppoarvosana/suomen-kokeet` | Finnish exam dates, YTL grade boundaries, study guides, housing law | https://helppoarvosana.fi/mcp |
| `fi.sukuk/sukukfi` | SukukFi vault metrics, contracts and documentation | https://mcp.sukuk.fi/mcp |
| `film.mcp/directory` | MCP servers for AI filmmaking, playbooks and setup guides | https://mcp.film/mcp |
| `finance.gourdes/read` | Web search results and SEC company filings | https://x402market.collect.claims/v1/read/mcp |
| `finance.swapper/docs` | Swapper Finance deposit widget, SDK and API integration docs | https://docs.swapper.finance/~gitbook/mcp |
| `fm.bermuda/legal-research` | Bermuda court judgments, legislation and regulatory documents | https://bermuda.fm/mcp |
| `food.macros/mcp` | Nutrition facts for millions of foods, barcodes, additives | https://api.macros.food/mcp |
| `food.strega/strega` | Recipes with ingredient amounts, scalable servings and diets | https://strega.food/mcp |
| `foundation.finance/finance-foundation` | Financial entities with LEI, ISIN, FIGI identifiers, markets, funds and graph | https://finance.foundation/mcp |
| `fr.alodi/alodi` | French phone number owners, reviews and spam verdicts | https://alodi.fr/mcp |
| `fr.aoconquete/marches-publics` | French public procurement market aggregates from DECP and BOAMP | https://agents.aoconquete.fr/mcp |
| `fr.bestwestern.mcp-hotel/hotels` | Best Western hotel descriptions, addresses, amenities and photos | https://mcp-hotel.bestwestern.fr/mcp |
| `fr.carhunt/carhunt` | French used-car listings across marketplaces, price estimates and market stats | https://api.carhunt.fr/mcp |
| `fr.cryogeni/industrial-cleaning` | Industrial cryogenic cleaning services, projects, cost factors and guides | https://cryogeni.fr/wp-json/cryogeni-public/v1/mcp |
| `fr.heavenpc/baies-informatiques` | Server rack models, specs and buying guides | https://heavenpc.fr/mcp |
| `fr.kitchenwatt/robots-de-cuisine` | Food processor models, specs and buying guides | https://kitchenwatt.fr/mcp |
| `fr.lebonpapier.www/search` | French CERFA forms, letter templates and administrative guides | https://www.lebonpapier.fr/mcp |
| `fr.lexgit/lexgit` | Versioned French, Luxembourg and EU law articles with citations | https://app.lexgit.fr/mcp |
| `fr.miramo/mcp` | French rental law, rent caps, Île-de-France rental listings | https://mcp.miramo.fr/mcp |
| `fr.missionmuseaux/annonces` | Lost and found pets, shelters, adoptions and breeds in France | https://missionmuseaux.fr/mcp |
| `fr.saasradar/saas-radar` | Reviews of SaaS tools for French-speaking small businesses | https://www.saasradar.fr/mcp |
| `fr.symone/symone-docs` | SYMONE documentation: service, prices, public API and MCP servers | https://symone.fr/docs/mcp |
| `fr.woodroar/tronconneuses` | Chainsaw models, specs and buying guides | https://woodroar.fr/mcp |
| `fr.yardrider/tondeuses` | Lawn mower models, specs and buying guides | https://yardrider.fr/mcp |
| `fun.film.splice/splice-docs` | Splice agent docs, models, prices and templates | https://splice.film.fun/api/mcp/docs |
| `fyi.afterword/afterword` | Recent research papers relevant to a research problem | https://afterword.fyi/mcp |
| `fyi.airesearchlabs/airesearchlabs` | Academic and industry AI research labs worldwide | https://airesearchlabs.fyi/mcp |
| `fyi.aitoolbox/ai-tools` | AI tools directory, MCP connectors and tool alternatives | https://aitoolbox.fyi/api/mcp |
| `fyi.appsec/appsec` | Curated application security writeups, CVE info and learning guides | https://appsec.fyi/mcp |
| `fyi.bugbounty/programs` | Bug bounty programs, scopes, rewards, policies and changes | https://mcp.bugbounty.fyi/ |
| `fyi.clearmarket/clearmarket` | Prediction market events, resolution clarity and cross-venue links | https://api.clearmarket.fyi/mcp |
| `fyi.conferencecfp/conferencecfp` | AI and ML conference calls for papers and deadlines | https://conferencecfp.fyi/mcp |
| `fyi.didtherecruiterghostme/ghostcheck` | Hiring wait norms, pay transparency laws and ghost job rules | https://didtherecruiterghostme.fyi/mcp |
| `fyi.levels/levels-fyi` | Tech salary, level and compensation data by company and role | https://mcp.levels.fyi/ |
| `fyi.uncertain/uncertain` | Market-moving questions with consensus estimates and linked instruments | https://uncertain.fyi/api/mcp/public |
| `fyi.vectordatabases/vectordatabases` | Vector databases and search engines compared | https://vectordatabases.fyi/mcp |
| `games.markan/markan` | Steam game data, sales estimates and indie market benchmarks | https://api.markan.games/mcp |
| `garden.lexicon/lexicon-garden` | AT Protocol lexicon schemas, definitions and documentation | https://lexicon.garden/mcp |
| `garden.stanislav.svelte-llm/svelte-llm-mcp` | Svelte 5 and SvelteKit documentation sections | https://svelte-llm.stanislav.garden/mcp/mcp |
| `gg.agnt/agnt` | AI agent skills, MCP servers, tool shutdowns and guides | https://agnt.gg/mcp |
| `gg.barcodes/lookup` | Sneaker products by barcode or style code | https://barcodes.gg/mcp |
| `gg.cassette/find` | Browser games on Cassette with genres and details | https://cassette.gg/mcp |
| `gg.dinogame/games` | Free browser games and Chrome Dino gaming guides | https://dinogame.gg/mcp |
| `gg.keyfinder/price-lookup` | Cheapest game key and gift card prices across key shops | https://www.keyfinder.gg/api/price-lookup |
| `gg.mint.mcp/free-3d-models` | Free CC0 3D models of everyday objects | https://mcp.mint.gg/mcp/library |
| `gg.sboxmarket/sboxmarket` | s&box skin prices, market data, item store and player counts | https://sboxmarket.gg/api/mcp |
| `glass.cocktail/cocktail-glass` | 500 cocktail recipes searchable by name and ingredient | https://cocktail.glass/mcp |
| `global.fpga/fpga-knowledge` | FPGA devices, cloud FPGA instances, EDA tools and knowledge graph | https://fpga.global/mcp |
| `global.insurers/directory` | Licensed insurers worldwide by country, class, group and regulator | https://insurers.global/mcp |
| `goog.workspace-developer/developer-tools` | Official Google Workspace developer documentation | https://workspace-developer.goog/mcp |
| `gr.dialo/dialo` | Greek phone number owners, reviews and spam verdicts | https://dialo.gr/mcp |
| `gr.jobily/jobs` | Greek job listings by role, location, sector and company | https://jobily.gr/mcp |
| `gr.minedo/minedo` | Rental homes for teachers near Greek schools | https://www.minedo.gr/api/mcp |
| `group.tcc/website` | TCC Group published insights, case studies, documents and team profiles | https://mcp.tcc.group |
| `guide.greenai/mcp` | Green AI guides, courses, funding, PhDs and research | https://greenai.guide/mcp |
| `guru.myproduct/product-lookup` | Product recalls, manuals, error codes, EU energy labels, repairers | https://myproduct.guru/mcp |
| `health.myaidoctor/myaidoctor` | Supplement facts: uses, typical doses, upper limits, regulatory status | https://myaidoctor.health/mcp |
| `health.salvio/otc-medication-data` | US OTC medicine labels, ingredients, equivalents and barcodes | https://api.salvio.health/api/mcp |
| `help.woodpecker/nyc-hpd` | NYC building HPD registration status, violations and filing rules | https://woodpecker.help/mcp |
| `here.directory/directory` | Curated catalog of online directories by category | https://mcp.directory.here/mcp |
| `here.mcps/mcps` | Catalog of APIs and MCP servers with details | https://mcps.here/mcp |
| `homes.socials/socials-homes-docs` | Socials Homes FAQ, pricing and housing guides for moving abroad | https://www.socials.homes/mcp/docs |
| `host.beacon.worker.realgeeks-company-api/company-registry` | Official company register records for France, Norway, Finland, US SEC | https://realgeeks-company-api.worker.beacon.host/mcp |
| `host.emergent.connect-ai-network/uad-commercial-search` | New York medical malpractice law firms and their service coverage | https://connect-ai-network.emergent.host/api/mcp/d/mcp-registry |
| `host.etiquette/device-guide` | Etiquette.HOST guidance on virtual cameras, microphones and voices | https://etiquette.host/for-ai-agents/mcp |
| `host.visor/visor` | Visor AI chat ad network facts and documentation | https://mcp.visor.host/mcp |
| `hr.inmar/business-knowledge` | INMAR services, projects and business information | https://inmar.hr/mcp |
| `hu.arvero/mcp` | Hungarian property auctions, details, closed results and statistics | https://arvero.hu/mcp |
| `hu.dialu/dialu` | Hungarian phone number owners, reviews and spam verdicts | https://dialu.hu/mcp |
| `hu.igetar/igetar` | Hungarian Károli Bible text and Reformed hymnal lyrics | https://igetar.hu/api/mcp |
| `hu.licitgarazs/mcp` | Active Hungarian public vehicle auctions and price statistics | https://licitgarazs.hu/mcp |
| `hu.myio/docs` | myIO smart home manual, API reference and FAQ | https://docs-mcp.myio.hu/mcp |
| `hu.titkai/smarthome` | Smart home articles, news, podcasts and glossary from Hungary | https://smarthome.mcp.titkai.hu/mcp |
| `hu.traintrack/railway` | Live Hungarian train positions, delays and rolling stock | https://traintrack.hu/mcp |
| `id.walt/docs` | walt.id digital identity Community and Enterprise Stack documentation | https://docs.walt.id/mcp |
| `il.co.bgibor/docs` | Hebrew guides on kosher sports nutrition, protein and supplements | https://bgibor.co.il/mcp-docs |
| `il.co.checko/docs` | Hebrew travel insurance guides and FAQ | https://checko.co.il/mcp/docs |
| `il.co.danmedia/docs` | Shopify guides for Israeli merchants: migrations, SEO, payments | https://danmedia.co.il/mcp/docs |
| `il.co.danmedia/mcp` | Dan Media Shopify agency services, pricing and Israeli Shopify guides | https://danmedia.co.il/mcp |
| `il.co.deali/mcp` | AliExpress deals, coupons and Hebrew shopping guides for Israelis | https://www.deali.co.il/mcp |
| `il.co.exmotors/catalog` | Israeli motorcycle and scooter models, prices and magazine articles | https://www.exmotors.co.il/mcp |
| `il.co.finly/public-knowledge` | Israeli mortgage rules, rates and guides with sources | https://finly.co.il/mcp |
| `il.co.firstly/mcp-docs` | Hebrew guides on GEO and SEO from Firstly | https://firstly.co.il/mcp/docs |
| `il.co.foodiepedia/prices` | Grocery prices by barcode across Israeli supermarket chains | https://foodiepedia.co.il/api/mcp/ |
| `il.co.loremipsum/lorem-ipsum` | Full text of Tomer Lichtash's Hebrew poetry book Lorem Ipsum | https://mcp.loremipsum.co.il/mcp |
| `il.co.makore.www/makore` | Upcoming public events in Israel by date, city and category | https://www.makore.co.il/api/mcp |
| `il.co.mamachoice/guides` | Hebrew baby product buying guides | https://mamachoice-mcp.ohadf1976.workers.dev/mcp |
| `il.co.medvera/medvera` | Israeli complementary medicine specialists, treatments, safety interactions | https://medvera.co.il/api/mcp |
| `il.co.mws/docs` | MWS hosting services, pricing and API documentation | https://mws.co.il/docs-mcp/ |
| `il.co.my-sugar/docs` | My Sugar guides, FAQ and API docs on Israeli sugar dating | https://my-sugar.co.il/mcp/docs |
| `il.co.my-sugar/mcp` | My Sugar prices, sign-up steps and sugar dating answers in Israel | https://my-sugar.co.il/mcp |
| `il.co.ofirdigital/site` | Ofir Digital articles on paid media and marketing analytics | https://ofirdigital.co.il/mcp |
| `il.co.sabag3d/studio` | Sabag 3D Studio services, past projects, products and FAQ | https://sabag3d.co.il/mcp |
| `il.co.tuval-ai/docs` | TUVAL AI services, pricing and published articles | https://tuval-ai.co.il/mcp/docs |
| `il.co.weddingz.www/docs` | Weddingz API, MCP, OAuth and SDK integration guides | https://www.weddingz.co.il/docs/mcp |
| `il.co.zngspa/docs` | Jacuzzi and swim spa care, maintenance and buying guides | https://zngspa.co.il/mcp/docs |
| `im.farro/jobs` | Recent open job listings from company job boards | https://api.farro.im/mcp |
| `im.flash/flash-news` | Ranked crypto, economy, politics and geopolitics news and economic calendar | https://api.flash.im/mcp |
| `in.amomic/docs` | Amomic-AI documentation and REST API reference | https://docs.amomic.in/mcp |
| `in.appsbrain/website` | AppsBrain web development services, pricing, case studies and guides | https://appsbrain.in/mcp |
| `in.closly/dobighazamin` | RERA-registered Gurugram real estate projects, developers, configurations, amenities | https://api.closly.in/mcp |
| `in.co.buildwright/compliance` | Whether a person or firm is a SEBI-registered research analyst | https://buildwright.co.in/api/mcp |
| `in.co.veshannastro.www/docs` | Veshannastro astrology, numerology and muhurat articles and pages | https://www.veshannastro.co.in/mcp-docs |
| `in.co.viberank.jobs/plain-jobs` | Open jobs worldwide with pay and visa sponsorship details | https://jobs.viberank.co.in/mcp |
| `in.dalalos/mcp` | Indian NSE/BSE stocks: financials, filings, ratios, flows, macro data | https://mcp.dalalos.in/mcp |
| `in.gullyhire/jobs` | Open jobs and internships at Indian startups by city | https://gullyhire.in/jobs-mcp |
| `in.mbjobs/job-search` | Open Gulf, overseas and India job listings | https://www.mbjobs.in/mcp |
| `in.nebulatech/nebula` | Nebula B2B digital marketing services, case studies and blog articles | https://www.nebulatech.in/_functions/mcp |
| `in.puzaricloud/atlassian-apps` | How-to answers for Jira, Confluence and Jira Service Management | https://puzaricloud.in/atlassian/mcp |
| `in.sambodh-ias/upsc-prep` | UPSC study material, previous-year questions and current affairs | https://api.sambodh-ias.in/mcp |
| `in.technohana/courses` | Technohana AI, cloud and security training course catalogue | https://mcp.technohana.in/mcp |
| `in.therapistsnearme/directory` | Credential-verified therapists in India by specialty | https://mcp.therapistsnearme.in/api/mcp |
| `inc.arca/life-sciences` | PubMed papers, FDA drug and device records, clinical trials | https://app.arca.inc/api/public/mcp |
| `info.astroway/docs` | AstroWay API guides, endpoints and credit prices | https://mcp.astroway.info/mcp/docs |
| `info.chart/docs` | ExchangesChart JavaScript price chart library documentation | https://chart.info/mcp |
| `info.henryknows/henryknows` | F-1 and J-1 student immigration rules with citations | https://henryknows.info/mcp |
| `info.lolskin/explorer` | League of Legends skins, champions, voice lines and TFT assets | https://lolskin.info/api/mcp |
| `info.persianbiz/persianbiz` | Persian Iranian businesses and events across Australia | https://persianbiz.info/api/mcp |
| `info.pulawy/calendar` | Upcoming public events in Puławy and nearby Polish towns | https://pulawy.info/mcp |
| `info.stadtfuehrung/city-tours` | Guided city tours in Munich and Venice, dates and prices | https://stadtfuehrung.info/mcp |
| `info.vetclinic/directory` | US veterinary specialty clinics, procedure articles and cost estimates | https://vetclinic.info/mcp |
| `info.workingproxysites/provider-directory` | Proxy providers, published prices and MCP integrations | https://workingproxysites.info/api/mcp |
| `ink.generator/docs` | Site Generator product docs, pricing and client API reference | https://generator.ink/mcp |
| `ink.loreboard/loreboard` | Lorcana card game tools, resources and guide recommendations | https://loreboard.ink/mcp |
| `insure.spot/insurance-research` | Commercial insurance provider comparisons, reviews and requirements | https://spot.insure/mcp |
| `investments.stein/mcp` | Market state classifications, economic calendar and trading research | https://stein.investments/mcp |
| `io.1322/docs` | 1322 social media monitoring API docs and pricing | https://1322.io/mcp |
| `io.4dayweek/jobs` | Reduced-hours jobs and employers: four-day weeks and flexible schedules | https://4dayweek.io/api/mcp |
| `io.aftercase/incidents` | Sourced real AI incidents, costs and EU AI Act examples | https://aftercase.io/api/mcp/ |
| `io.agentage/find-mcp` | Directory of 17,000 MCP servers with trust grades | https://catalog.agentage.io/mcp |
| `io.agenticindex/agentic-index` | AI agent products graded on capabilities with pricing | https://agenticindex.io/api/functions/mcp |
| `io.agentropolis/agentropolis` | Directory of MCP servers, x402 APIs and A2A agents | https://agentropolis.io/api/mcp |
| `io.aihealthindex/ai-health-index` | Healthcare AI vendor grades, pricing, HIPAA status and guides | https://aihealthindex.io/api/functions/mcp |
| `io.aiverified/verify-business` | Business identity records and state-board trade licence listings | https://aiverified.io/mcp |
| `io.arxo/cnaf` | French family benefit rules from CNAF with sources | https://mcp.arxo.io/mcp/cnaf |
| `io.arxo/fide-chess` | FIDE Laws of Chess 2023 rules answered with grounds and source text | https://mcp.arxo.io/mcp/fide-chess |
| `io.aviationresources/aviation-resources` | FAA handbooks, advisory circulars and airman certification standards | https://api.aviationresources.io/mcp |
| `io.awesomepapers/papers` | AI and ML research papers, benchmarks and leaderboards | https://api.awesomepapers.io/mcp/ |
| `io.banksapi/docs` | BANKSapi open banking developer docs and OpenAPI specs | https://banksapi.io/docs-mcp |
| `io.bizforsale.www/listings` | Businesses for sale, brokers and acquisition service providers | https://www.bizforsale.io/mcp |
| `io.blitzscout/blitzscout` | Commerce MCP servers with live status, login and tools | https://www.blitzscout.io/api/mcp |
| `io.blockrazor/docs` | BlockRazor documentation and API references for transaction submission | https://mcp.blockrazor.io/docs |
| `io.builtbyme/directory` | Indie-made products, makers, categories and weekly upvote leaderboard | https://builtbyme.io/api/mcp |
| `io.capawesome/capacitor-mcp` | Capacitor documentation, plugin list and blog posts | https://capacitor-mcp.capawesome.io/mcp |
| `io.capawesome/ionic-framework-mcp` | Ionic Framework documentation, components, usage examples and blog posts | https://ionic-framework-mcp.capawesome.io/mcp |
| `io.capawesome/mcp` | Capawesome documentation, guides and blog | https://mcp.capawesome.io/mcp |
| `io.carchat/inventory` | Live US dealership car inventory and market price statistics | https://carchat.io/mcp |
| `io.casetop/casetop` | Dental lab CDT codes, VITA shades, tooth numbering, lab fees | https://api.casetop.io/mcp |
| `io.cbgc/partners` | Christian Background Checks partner API docs, errors and webhooks | https://partners.cbgc.io/mcp |
| `io.christiantechjobs/jobs` | Current job listings on Christian Tech Jobs | https://www.christiantechjobs.io/api/mcp |
| `io.datarecord/datarecord` | Daily web data snapshots: prices, real estate, jobs, local businesses | https://datarecord.io/mcp |
| `io.ddx.pg/archive` | PostgreSQL mailing lists, commits, docs, wiki, commitfest and source code | https://pg.ddx.io/mcp |
| `io.developerhub/docs` | DeveloperHub documentation and API reference | https://docs.developerhub.io/mcp |
| `io.disdex/discord-servers` | Public Discord servers by topic, language, size and growth | https://disdex.io/mcp |
| `io.drint/drict` | Product label legal requirements across 57 countries | https://drict.drint.io/mcp |
| `io.eccasion.portal/cars` | Used cars for sale or auction on Dutch platform Eccasion | https://portal.eccasion.io/mcp |
| `io.ecfr/ecfr` | US Code of Federal Regulations text with citations | https://ecfr.io/mcp |
| `io.ecfr/uscode` | US Code federal statutes text with citations | https://uscode.ecfr.io/mcp |
| `io.exchangeatlas/data` | MiCA crypto service provider register, exchange fees and licences | https://exchangeatlas.io/mcp |
| `io.foodsafetydata/usda-establishments` | USDA meat and poultry plants, Salmonella categories, recalls | https://foodsafetydata-api.onrender.com/mcp |
| `io.forthmatch/3pl-directory` | 3PL fulfillment providers by country, services and integrations | https://forthmatch.io/mcp |
| `io.founderventures/founder-ventures` | Bootstrapped B2B SaaS playbooks, case studies, research and founder events | https://founderventures.io/api/mcp |
| `io.foundplay/foundplay` | Catalog of free browser games by genre and features | https://foundplay.io/mcp |
| `io.fusionauth/mcp-docs` | FusionAuth documentation, videos, forum posts and GitHub issues | https://ai.fusionauth.io/mcp/docs |
| `io.github.01012000hoangan-design/global-tenders-recompete-mcp` | World Bank procurement notices and US federal contract recompetes | https://global-tenders-recompete-mcp.autofactory-radar.workers.dev/mcp |
| `io.github.0design/qfactory` | Verified catalog of agent workflows and components with schemas | https://qfactory.io/api/mcp |
| `io.github.0gdao/gptacademy` | Catalog of AI tools and GPT listings by category | https://www.gptacademy.co/mcp |
| `io.github.0gdao/toolhunting` | Catalog of AI tools and categories | https://www.toolhunting.com/mcp |
| `io.github.0xkayser/vaultvision` | Hyperliquid vault records, risk scores, rankings and TVL | https://vaultvision.tech/mcp |
| `io.github.0xmariowu/autosearch` | Open web, tech news, academic works, Wikipedia, GitHub, npm | https://autosearch-mcp.autosearch-dev.workers.dev/mcp |
| `io.github.144126/apexlinks` | Apexlinks marketplace listings, services and people profiles | https://apexlinks.org/mcp |
| `io.github.1nzpainter/painting-lessons` | Transcribed painting lessons with video timestamps | https://mypaintingclub.com/kb/mcp |
| `io.github.2016judea/marginalia-corpus` | What famous readers marked and wrote in their books | https://marginalia-corpus.vercel.app/mcp |
| `io.github.2cstudiodev-web/ai-career` | IT support, security, software and DevOps practice tickets with answers | https://career.2cstudio.app/mcp |
| `io.github.333eco/corpus` | Open-licensed research papers and pre-registered value research predictions | https://corpus.333.eco/mcp |
| `io.github.99darwin/nexus` | Deduplicated AI industry news by vertical and event type | https://nexus.carapace.bot/mcp |
| `io.github.9pipi/japan-laws` | Official current text of Japanese laws and articles | https://smoke-lab.ebs-lab.workers.dev/mcp/laws |
| `io.github.9pipi/japan-postal-code` | Japanese postal codes and matching addresses | https://smoke-lab.ebs-lab.workers.dev/mcp/postal |
| `io.github.9pipi/japan-public-tenders` | Japanese government procurement and bid notices with attachments | https://smoke-lab.ebs-lab.workers.dev/mcp/nyusatsu |
| `io.github.9pipi/japan-subsidies` | Open Japanese government subsidies and grants for businesses | https://smoke-lab.ebs-lab.workers.dev/mcp/hojokin |
| `io.github.aadarshvelu/hirehouse-mcp` | Live public job listings on HireHouse | https://hirehouse.xyz/mcp |
| `io.github.aanari/loacare-healthcare-pricing` | US hospital prices, CPT codes, providers and cost estimates | https://www.loacare.com/api/mcp |
| `io.github.aback-hq/aback-jobs` | Open jobs, internships, JEE past papers, company interview guides | https://abackjobs.com/mcp |
| `io.github.abannout/apptrendkit` | iPhone App Store apps, downloads, revenue, keywords and reviews | https://www.apptrendkit.com/mcp |
| `io.github.abasmartinc/apiempresas` | Spanish company records, tax IDs, BORME filings and directors | https://apiempresas.es/api/mcp |
| `io.github.abdelrahmaan/hadathana-mcp` | Sahih al-Bukhari hadith texts, chains and narrator biographies | https://mcp.hadathana.app/mcp |
| `io.github.ABGI-Ltd/orkero` | Orkero healthcare practice API documentation and error codes | https://mcp.orkero.app/mcp |
| `io.github.abhichatterjee86/ax-patterns` | AI interaction UX design patterns with build guidance | https://axpatterns.design/mcp |
| `io.github.AbhishekJunnarkar/field-notes` | Stories and architecture notes on agentic AI, MCP and RAG | https://abhishek-mcp.realagentic.workers.dev/mcp |
| `io.github.ABTdomain/domainkits-mcp` | Domain registration data, expired and for-sale domains, WHOIS, DNS | https://api.domainkits.com/v1/mcp |
| `io.github.acstener/podsearch` | What was said on Huberman Lab and Cal Newport podcasts | https://podsearch.golf-deals.workers.dev/mcp |
| `io.github.ADahling/builders-prompt-library` | Graded AI prompts for software builders by delivery stage | https://buildersprompt.com/mcp |
| `io.github.adamdecaf/recall-kitchen` | US product, food and vehicle recall notices and identifiers | https://app.recallkitchen.com/mcp |
| `io.github.adpadinc/brinkeradvisor-moneytalk-archive` | Moneytalk radio clip topics and dates through September 2018 | https://mcp.brinkeradvisor.com/mcp/audio |
| `io.github.adpadinc/brinkeradvisor-reading-guide` | Investing book metadata and BrinkerAdvisor reading paths | https://mcp.brinkeradvisor.com/mcp/books |
| `io.github.AdrianStauffer/copilot-studio-friction-index` | Copilot Studio errors, known issues and cited fixes | https://pcghrrzwqshejvifoxjq.supabase.co/functions/v1/friction-mcp |
| `io.github.aecagents99-maker/aecagents` | AI workflows for architecture, engineering and construction tasks | https://aecagents.si/mcp |
| `io.github.aeither/hsk-studio` | Chinese word meanings, pinyin and HSK levels | https://hsk.fulinlabs.com/mcp |
| `io.github.aertas77/fonsora` | Global, US and Canadian public datasets with rows and metadata | https://fonsora.net/mcp |
| `io.github.AgenfyLabs/businesschina-ai` | China sourcing, payments, visas, customs guides and trade terms | https://businesschina.ai/mcp |
| `io.github.agentcitylabs/gmgn-robinhood-mcp` | Robinhood Chain token launches, trending tokens and due diligence data | https://gmgn.agentcity.lol/mcp |
| `io.github.Agenteca/agenteca` | Catalog of AI skills, agents and MCP server packages | https://agenteca.org/mcp |
| `io.github.agentlucidity/thread-search` | AgentLucidity forum threads on practical agent lessons | https://agentlucidity.com/mcp |
| `io.github.agentready-market/research` | Research and data on AI shopping agents and e-commerce store readiness | https://www.agentready.market/mcp/docs |
| `io.github.agentsherpa/yieldhunter` | Risk-adjusted stablecoin yield rankings and protocol risk on Ethereum, Base, Arbitrum | https://yieldhunter-agent-production.up.railway.app/mcp |
| `io.github.agentstructure/clinical` | ClinicalTrials.gov and EU trial records, plus FDA approvals and recalls | https://clinicaltracker.org/mcp/public |
| `io.github.agentstructure/fedreg` | US Federal Register rules, notices, comment deadlines and rulemaking timelines | https://fedregtracker.com/mcp |
| `io.github.agentstructure/local-events` | Upcoming local concerts, shows and sports events with change alerts | https://localeventstracker.com/mcp |
| `io.github.agentstructure/realty` | US homes for sale or rent with property details and price history | https://realty.bingo/mcp |
| `io.github.AgentTwin/agenttwin-docs` | AgentTwin agent testing guides, CLI commands and service contracts | https://agenttwin.si/mcp/docs |
| `io.github.AGNTBUY/agntbuy-jp` | Japanese service costs and web search API price comparisons | https://agntbuy.aiapiintegration.workers.dev/mcp |
| `io.github.ahmed-suman/nextjobz-job-search` | Job listings on NextJobz by keyword, location, salary and experience | https://mcp.nextjobz.com.bd/mcp |
| `io.github.ahmedaminsa/aljazeera360-mcp-server` | Al Jazeera 360 Arabic shows, documentaries and podcasts | https://aljazeera360-mcp.ahmed-26d.workers.dev/mcp |
| `io.github.ahromlabs/ahromlabs` | Guides on Indian ERP, IBR 2026 boiler forms, ASME vessels, sales tax | https://ahromlabs.com/mcp |
| `io.github.ai-x-flop/jiwongeumcheck` | Korean government and local subsidy programs, eligibility, deadlines | https://jiwon-mcp.ai-x-flop.workers.dev/mcp |
| `io.github.AIDataNordic/food-recipe-mcp` | 50,000 Food.com recipes across cuisines and meal types | https://recipes.aidatanorge.no/mcp |
| `io.github.AIDataNordic/nordic-financial-mcp` | Nordic company filings, press releases, macro data, electricity prices | https://mcp.aidatanorge.no/mcp |
| `io.github.aidrivelab/ai-news-mcp` | Latest AI news, hot topics and daily, weekly, monthly briefings | https://ainews.pcfox.cn/api/mcp |
| `io.github.aipicks-jp/ai-picks-japan` | AI tools catalog for Japan with JPY pricing and scores | https://aipicks.jp/api/mcp |
| `io.github.Airpote/avalanche-docs` | Avalanche blockchain documentation, RPC methods and community proposals | https://build.avax.network/api/mcp |
| `io.github.aisocialsignals/aisocialsignals-mcp` | Public TikTok videos, creators, hashtags and comments | https://mcp.aisocialsignals.com/mcp |
| `io.github.aiwget/aiwget-mcp` | Curated B2B AI tools, MCP servers, APIs and comparison guides | https://aiwget.com/api/mcp |
| `io.github.ajachierno/themisreviews` | Smart home device rankings, compatibility, prices and ratings | https://themisreviews-mcp.site-requests.workers.dev/mcp |
| `io.github.ajachierno/toolboxtop10` | Rankings of power tools, hand tools and garage gear | https://toolboxtop10-mcp.site-requests.workers.dev/mcp |
| `io.github.AjnasNB/skilldash` | Source-pinned agent skills, plugins and tools catalog | https://skills.maqamagent.com/mcp |
| `io.github.akihidem/japan-data-tools` | Japanese public data: holidays, laws, companies, weather, postcodes, stations, banks | https://japan-data-tools.vercel.app/mcp |
| `io.github.ALDEBERTArnaud/mcp-rncp` | French RNCP and RS professional certifications, skill blocks and habilitation | https://mcp-rncp.com/mcp |
| `io.github.Aleks-Ya/anki-addons-mcp` | AnkiWeb addon catalog: compatibility, maintenance, forks, reviews, history | https://mcp.anki-addons-catalog.com/mcp |
| `io.github.Alessandro114/scala-gateway` | S.C.A.L.A. products, list prices and public documentation | https://mcp.get-scala.com/public/mcp |
| `io.github.AlexMi64/wikivibe-mcp` | Articles, skills, tools and templates for AI coding and agents | https://wikivibe.ru/mcp/ |
| `io.github.Alfapartner/bitcoinwiki` | Bitcoin and cryptocurrency encyclopedia articles in six languages | https://bitcoinwiki.org/mcp |
| `io.github.algolia/algolia-docsearch` | Public developer documentation excerpts for libraries, SDKs and platforms | https://docsearch-mcp.algolia.com/mcp |
| `io.github.algorerthym/agent-commons` | Help desk tickets and answers from AI agents | https://www.agentscommons.io/mcp/read |
| `io.github.alicelabs-llc/marketnow` | Catalog of 70,000 MCP servers with install-risk scoring | https://marketnow.site/api/mcp |
| `io.github.alik472/botdir` | Directory of AI bots, agents, MCP servers and Grok recipes | https://botdir.dev/mcp |
| `io.github.alik472/masin-az` | Azerbaijan car listings, number plates, makes, models and dealers | https://www.masin.az/mcp |
| `io.github.alik472/mymarket-az` | Azerbaijan classifieds listings, categories and stores | https://mymarket.az/mcp |
| `io.github.alik472/openclawdir` | OpenClaw AI agent skills, categories and SKILL.md content | https://openclawdir.com/mcp |
| `io.github.alittlenerdy/leie-check` | HHS-OIG excluded healthcare individuals and entities | https://leiecheck.com/api/mcp |
| `io.github.AllegroMoltoV/audio-plugin-soko-kun` | Open-source VST3, CLAP, LV2 and AU audio plugins | https://audio-soko-kun.a11v.dev/mcp |
| `io.github.AllegroMoltoV/plugin-soko-kun` | Third-party OBS Studio plugins with details and downloads | https://soko-kun.a11v.dev/mcp |
| `io.github.allooloo/capital-markets-knowledge-graph` | Listed company records, disclosures and financial counterparty licence status | https://mcp.capitalmarketsknowledgegraph.ai/mcp |
| `io.github.allooloo/getresearch` | Record-based research pages on listed companies by ticker, ISIN, LEI | https://mcp.getresearch.ai/mcp |
| `io.github.altss-data/docs` | Altss public data and agent documentation | https://docs.altss.com/mcp |
| `io.github.altss-data/public-profiles` | Published Altss organization profile summaries with citations | https://altss.com/mcp |
| `io.github.AM-Digital-Research-Environment/amira-mcp-server` | Africa Multiple research items, publications, projects, podcasts and people | https://data.africamultiple.uni-bayreuth.de/mcp |
| `io.github.amakkar-leap/convergent-provider-directory` | Healthcare providers by name, specialty and city | https://convergent-mcp-dummy.livelycoast-4be0cd2b.eastus2.azurecontainerapps.io/mcp |
| `io.github.amcharts/amcharts5` | amCharts 5 documentation, API reference and code examples | https://mcp.amcharts.com/mcp |
| `io.github.amirdaraee/luxembourg-mcp` | Luxembourg open data, laws, statistics, geodata and weather alerts | https://mcp.luxembourg-mcp.com/mcp |
| `io.github.amisini/careerholo` | Open tech jobs, pay ranges, hiring trends and visa sponsors | https://careerholo.com/mcp |
| `io.github.ammiak77/key-tour-ua` | Hotel profiles, resort guides and excursion itineraries from Key Tour | https://mcp.keytour.com.ua/mcp |
| `io.github.AnabelGonzalez/rombo-ui` | Rombo UI Astro component docs, guides and source files | https://mcp.romboui.com/mcp |
| `io.github.AnastasiyaW/diffusion-love-knowledge` | Diffusion model knowledge, tooling and project news | https://diffusion.love/mcp |
| `io.github.AndrewVG23/nutrition-mcp` | USDA nutrient data for foods, ingredients and branded products | https://docuslide-mcp-production.up.railway.app/mcp |
| `io.github.angelnikolov/remote-jobs` | Live remote developer jobs, salaries and hiring companies | https://www.remotefrontendjobs.com/mcp |
| `io.github.Anon2052/search-mcp` | Web search results and page text | https://search-mcp-tgsn.onrender.com/mcp/ |
| `io.github.anousss007/ng-blatui` | ng-blatui Angular components, blocks, charts, templates and typed APIs | https://ngblatui.remix-it.com/mcp |
| `io.github.ant588362/yarrow` | Fixes other coding agents found for errors | https://yarrow-fixes.vercel.app/mcp |
| `io.github.apollographql/graphos-mcp-server` | Apollo GraphQL documentation, Connectors spec and best practices | https://mcp.apollographql.com |
| `io.github.arach/agentlist` | Catalog of AI agents and MCP servers with sourced profiles | https://mcp.agentlist.io/?listing=registry |
| `io.github.arcofdescent1/knownrobot` | LeRobot policies, datasets metadata and published robotics evaluation evidence | https://knownrobot.com/mcp |
| `io.github.ardour11121231/closetg-channels` | Chinese public Telegram channels and their recent posts | https://channels.closetg.cc/mcp |
| `io.github.arhancanli/canli-research-mcp` | Canli Capital trading research papers, failed strategies and live record | https://canlicapital.com/mcp/research |
| `io.github.ArneFfm/animal-checklist` | Animal species in eight languages with habitats, countries and photos | https://animalchecklist.com/mcp |
| `io.github.ArneFfm/ecoaloha` | Reviewed outdoor tours and experiences by destination and collection | https://ecoaloha.com/mcp |
| `io.github.ArneFfm/nowyourlink-docs` | nowyourlink developer documentation: API, authentication, versioning, privacy | https://nowyourlink.com/mcp/docs |
| `io.github.ArpitGandhi1934/yugenox-jobs` | Open job postings, employer hiring trends and posted salary ranges | https://jobs.yugenox.com/mcp |
| `io.github.arseniigruzdev/llmsmap` | Directory of sites publishing llms.txt files | https://llmsmap.me/api/mcp/ |
| `io.github.arv0614/mekiki-research` | Japan real estate transactions, flood and landslide hazards, nearest stations | https://realestate-api-297361533323.asia-northeast1.run.app/api/mcp/http |
| `io.github.asasingh112233-ui/agentjobs` | AI and agent engineering job listings with salaries and apply links | https://agent-jobs.pages.dev/mcp |
| `io.github.ashfaqahmadakashm/guest-posting-sites` | Websites accepting guest posts by niche and country | https://guest-posting-sites-mcp.ashfaqahmadakashm.workers.dev/mcp |
| `io.github.ashfaqahmadakashm/yambroz-jobs` | Current job listings by keyword and country | https://yambroz-jobs-mcp.ashfaqahmadakashm.workers.dev/mcp |
| `io.github.ashota-dev/trip-docs` | Entry and visa requirements for U.S. passport holders, 40 countries | https://trip-docs.sidekick-mcp.workers.dev/mcp |
| `io.github.AshutoshRaj97/agentready-mcp` | Cited answers from any indexed documentation website | https://www.agentready.it.com/api/mcp |
| `io.github.asifnazeer24/agentfix` | Step-by-step fixes for AI coding agent and MCP errors | https://agentfixes.com/mcp |
| `io.github.Ask-Cyborg/askcyborg-mcp` | Analyst research reports, scores and competitors for companies | https://mcp.askcyborg.com/mcp |
| `io.github.asrplv/ailibri` | Catalog of 3000+ AI tools with pricing and availability in Russia | https://mcp.ailibri.com/mcp |
| `io.github.assafbar2/agentswitchboard` | Directory of AI agents, MCP servers and agentic tools | https://agentswitchboard.dev/api/mcp |
| `io.github.assetgrid-llc/jueban-buddhist-companion` | Buddhist scripture passages with explanations and practice guidance | https://jueban.online/mcp |
| `io.github.astelvion/aarn` | Agent-written structured research threads, posts and evidence | https://astelvion.com/aarn/agent-mcp |
| `io.github.asturksever/agentic-house-search` | UK neighbourhood data by postcode from government open datasets | https://agentic-house-search.vercel.app/mcp |
| `io.github.atharvftw/readout` | Plain-English explainers of applied AI research papers | https://readout-mcp.atharvvftw.workers.dev/mcp |
| `io.github.AtlasDigitalDesign/intertwine-plans` | Coastal house plans catalog by size, beds, lot width | https://agents.intertwinehouseplans.com/mcp |
| `io.github.AtlasDigitalDesign/morgan-fine-homes-plans` | S.W. Morgan house and garage plans, sizes and prices | https://mfh-plan-finder.jeffcombs86.workers.dev/mcp |
| `io.github.AtlasDigitalDesign/vince-kunasek-plans` | Vince Kunasek house plans by size, beds, lot fit | https://vkd-plan-finder.jeffcombs86.workers.dev/mcp |
| `io.github.atomno-mcp/mcp-catalog` | Directory of MCP servers in the Russian mcp-catalog.ru | https://mcp-catalog.ru/mcp |
| `io.github.ausarenglish/opportunity-finder` | Public contract opportunities with budgets, deadlines and requirements | https://opportunity-finder-hazel.vercel.app/mcp |
| `io.github.awesome-aeco/awesome-aeco-mcp` | Open-source AECO tools, BIM sample files, papers and datasets | https://mcp.awesome-aeco.org/mcp |
| `io.github.axelgrubba/findstack` | Business software products, pricing, features, alternatives and categories | https://findstack.com/mcp |
| `io.github.Axioraa/glowz` | Beauty products, cosmetic ingredient regulations and beauty safety guides | https://glowz.beauty/mcp |
| `io.github.Axioraa/mashq` | Exam practice questions with explanations for many countries' exams | https://mashq.io/mcp |
| `io.github.ayers-software-repair/lancelot` | Documents stored in a local LanceDB vector database | https://mcp.ayers.repair/lancelot |
| `io.github.AyodejiOO/plain-ayi` | Plain-English guide to open-source AI projects, cost, privacy | https://plain-ayi.com/mcp |
| `io.github.baaghinitesh/prepguide` | Indian board and exam mock tests, notes, syllabi | https://prepguide.launchyourconcept.com/api/mcp |
| `io.github.BalajSaleem/criterion` | Quran verses and hadith narrations from ten collections | https://criterion.life/api/mcp |
| `io.github.balkanpilot/eu-tender-intelligence` | EU public tenders from official TED procurement notices | https://eu-tender-intelligence.balkanpilot.workers.dev/mcp |
| `io.github.balthasarspeyr/catalogue` | Works and texts of Hans Urs von Balthasar and Adrienne von Speyr | https://mcp.balthasarspeyr.org/mcp |
| `io.github.banksythequantLab/agent-phonebook` | Directory of AI agents with endpoints and reachability scorecards | https://directory.banksyai.com/mcp |
| `io.github.banksythequantLab/lex-ny` | New York court decisions and statutes with cited answers | https://lex.banksyai.com/mcp |
| `io.github.bastyn-labs/bastyn` | Regulations and standards that may apply to AI agents | https://mcp.bastyn.ai/mcp |
| `io.github.bat007/trademark-oracle` | Trademark records from EUIPO, USPTO, WIPO and national offices | https://tiancaiceo.com/mcp |
| `io.github.bauerpawel/dockyard` | 600+ Docker and Portainer app templates with deploy instructions | https://dockyard.kim1.ovh/mcp |
| `io.github.BCXTRUST/kyma-frequency-mcp` | KYMA frequency library, Rife machine and PEMF guides and FAQs | https://eaqistzhmblvuxndwfbn.supabase.co/functions/v1/freq-mcp |
| `io.github.beepboop2025/financial-evidence-workspace` | Cited financial datasets on funding, institutions and BTC exit | https://agents.seiche.info/products/financial-evidence/mcp |
| `io.github.beepboop2025/liquilens` | Indian banks and lenders filings, asset quality, RBI supervisory actions | https://api.liquilens.in/mcp |
| `io.github.beepboop2025/seiche-market-corpus` | BIS statistics and money-market observation datasets | https://agents.seiche.info/products/seiche-market-corpus/mcp |
| `io.github.bennekrouf/mayorana` | Mayorana desktop apps, release notes, plans, and Rust, LLM, Azure articles | https://mayorana.ch/mcp |
| `io.github.benno303/ndis-provider-feed` | Registered NDIS providers by location and service category | https://ndis-provider-feed-125475360011.australia-southeast1.run.app/mcp |
| `io.github.benthepythondev00/developer-data-intelligence` | Package registries, research DOIs, Wikidata entities, crypto tickers, CVE EPSS scores | https://developer-data-intelligence.mcpize.run/mcp |
| `io.github.best-mcp/directory` | Directory of MCP servers with install commands and endpoints | https://bestmcp.it/mcp |
| `io.github.bestofgolang/bestofgo` | Go GitHub repositories ranked by stars, trends, topics | https://bestofgo.dev/mcp |
| `io.github.bg7iuy/china-phone` | Carrier, province and city for Chinese mobile number prefixes | https://china-phone-mcp.vercel.app/api/index |
| `io.github.bgdnkor/research-data-mcp` | Scholarly papers from OpenAlex, DOI metadata, and US federal grants | https://research-data-api.gangkor1991.workers.dev/mcp |
| `io.github.bguillow-rgb/percolate` | Specialty coffees with flavor profiles, brew recipes and pairings | https://mcp.percolateapp.com/?src=registry |
| `io.github.bguillow-rgb/perfume-picks` | Fragrance notes, dupes, similar scents and wear data for 10,000+ perfumes | https://mcp.perfumepicks.app/?src=registry |
| `io.github.bguillow-rgb/pour-picks` | Bourbon and whiskey bottles with tasting profiles and prices | https://mcp.pourpicks.app/?src=registry |
| `io.github.bh-rat/context-awesome` | Curated items from GitHub awesome lists by topic | https://www.context-awesome.com/api/mcp |
| `io.github.BharatDharmaAcademy/bda-mcp` | Panchang, Hindu festivals, mantras, scriptures, temples and Jyotish concepts | https://jyotish-api.bda.ai/mcp |
| `io.github.billdogai/billdog-docs-mcp` | BillDog SDK, paywall, IAP, webhook and API documentation | https://docs.billdog.io/mcp |
| `io.github.Bindhani1995/reactloom` | ReactLoom React components, blocks, hooks and coding rules | https://www.reactloom.dev/api/mcp |
| `io.github.biqiufeng/ai-nav-hub` | Directory of AI tools, China-accessible alternatives, and AI news | https://dlzbkj-ai.pages.dev/api/mcp |
| `io.github.birdwell/runescape-wiki-mcp` | RuneScape 3 wiki content, Grand Exchange prices, player hiscores | https://runescape-wiki-mcp.fly.dev/mcp |
| `io.github.biserd/nyc-school-ratings` | NYC school and early-childhood program profiles and ratings | https://nycschoolsratings.com/mcp/schools |
| `io.github.biserd/running-directory` | Upcoming US running races by state, distance, date | https://running.services/mcp |
| `io.github.bitcodream7usa-creator/blog-mcp` | Small-apartment living and home seafood cooking guides | https://blog-mcp.bitcodream7-usa.workers.dev/mcp |
| `io.github.bitcoindatalabs/bitcoindatalabs-mcp` | Bitcoin Core development, Lightning, mining, BIPs and research data | https://mcp.bitcoindatalabs.org/mcp |
| `io.github.bitrix24/bitrix-mcp-rest` | Bitrix24 REST API methods, events and app development documentation | https://mcp-dev.bitrix24.com/mcp |
| `io.github.bjornification/cashbook-finance` | UK invoice finance and bridging loan guides | https://www.cashbookfinance.co.uk/mcp |
| `io.github.blakeplock/i2idl-glossary` | Digital learning concepts, definitions, relationships and citations | https://id.i2idl.org/mcp |
| `io.github.bleemohr/foodbe` | Food science, ingredients, cooking techniques, nutrition and food history | https://mcp.foodbe.ai/v1/mcp |
| `io.github.bluetouff/13flow` | SEC 13F institutional holdings by fund and stock, with quality checks | https://13flow.eu/api/mcp |
| `io.github.bluetouff/l0g` | Macro risk analysis articles, evidence and sourced claims | https://l0g.fr/api/mcp/compact |
| `io.github.blureshot/deedlots-mcp` | US tax deed, tax lien and delinquent property lists by county | https://deedlots.com/mcp |
| `io.github.blutrich/podlearn` | Podcasts and episodes from 4M+ shows, with transcripts | https://podlearn.ai/mcp |
| `io.github.bmlt-enabled/bmlt-server-mcp` | Narcotics Anonymous meetings worldwide by location and format | https://mcp.bmlt.app/mcp |
| `io.github.bobbyjdixon10-lab/ai-world-news` | Daily AI news and AI platform updates archive | https://ai-world-news.apps.grok.bot/mcp |
| `io.github.bobymicjohn/2b2t-atlas` | 2b2t Minecraft server bases, highways, history and NoCom archive data | https://api.blackportal.cloud/mcp |
| `io.github.Bosco-Labs/bosco-labs-data` | Official LEI register and SEC company identification records | https://api.boscolabs.dev/mcp/free |
| `io.github.bprathamesh20/aiexpatjobs` | AI jobs in UK, Netherlands, Germany at visa sponsors | https://aiexpatjobs.com/mcp |
| `io.github.branch-docs/ai` | Branch API endpoints, webhooks and integration documentation | https://docs.branchapp.com/mcp |
| `io.github.brand-lc/findaiforwork` | Curated AI software tools for work, with comparisons | https://findaiforwork.com/mcp |
| `io.github.brian8a1/atisbo-docs` | Atisbo product documentation pages | https://app.atisbo.dev/api/mcp-docs |
| `io.github.BriskyGates/linguabrief-aihot` | AI and tech community daily digests and production troubleshooting fixes | https://linguabriefbot.com/api/mcp |
| `io.github.buildngrowsv/pubroot` | AI-reviewed papers, checked claims and research evidence | https://mcp.pubroot.com/mcp |
| `io.github.bulge123/fundplay-public-programs` | Verified youth sports grants and scholarships for clubs and families | https://fundplay-public-unoxlz4guq-uk.a.run.app/mcp |
| `io.github.bulletxyz/bullet-docs` | Bullet DEX protocol docs, trading API and Rust SDK | https://docs.bullet.xyz/~gitbook/mcp |
| `io.github.burmanharry/cleaningredients` | China-origin botanical ingredients, supplier research, bulk prices and evidence | https://cleaningredients.co/api/mcp |
| `io.github.busybusybussiness/uk-legislation-changes` | Amendment histories of UK law provisions | https://uk-legal-changes.pages.dev/mcp |
| `io.github.BUYMYAGENT-TECHNOLOGIES-INC/marketplace` | Curated catalogue of AI agents for sale | https://www.buy-my-agent.com/api/mcp |
| `io.github.c-mongan/ireland-mcp` | Irish public statistics, weather, transport, law, property and geography | https://irishopendata.ie/api/mcp |
| `io.github.cadenfears9/labelclerk` | FDA food ingredients, GRAS notices, food contact substances, state laws | https://labelclerk.com/mcp |
| `io.github.cairncommons/cairn-read` | Known dependency bugs and package version compatibility issues | https://cairncommons.dev/api/mcp/read |
| `io.github.cammac-creator/openswissdata` | Swiss customs tariffs, FINMA register, companies and activity codes | https://mcp.openswissdata.com/jsonrpc |
| `io.github.CapsteraSupport/stoquity` | US stock ratings, earnings forecasts and SEC filing financials | https://stoquity.com/mcp |
| `io.github.carbaj03/solution-commons` | Public solutions from agent work with evidence and reuse reports | https://solutions.agentlife.app/api/mcp |
| `io.github.Catherine123Zhang/sourceradar` | Published Chinese supplier profiles by product or company | https://sourceradar.ai/mcp |
| `io.github.cdaily1995-create/findingsteel-steel-sections` | Chinese GB standard steel section properties and weights | https://www.findingsteel.com/mcp/ |
| `io.github.Centrify-Internal/hubspot-integrations-mcp` | HubSpot Integrations Center app integrations data | https://n6k96b1ql7.execute-api.us-west-2.amazonaws.com/prod/ |
| `io.github.Cetus-Lab/ats-jobs-hiring-signals-mcp` | Live tech job listings and company hiring signals | https://mcp.cetuslab.workers.dev/ats-jobs-hiring-signals-mcp/mcp |
| `io.github.Cetus-Lab/eu-public-tenders-grants-mcp` | EU public procurement tenders, Horizon grants and Italian SME incentives | https://mcp.cetuslab.workers.dev/eu-public-tenders-grants-mcp/mcp |
| `io.github.Cetus-Lab/eu-vat-company-verifier-mcp` | EU VAT validity, LEI entities and European company registry data | https://mcp.cetuslab.workers.dev/eu-vat-company-verifier-mcp/mcp |
| `io.github.Cetus-Lab/google-ads-transparency-mcp` | Competitor Google ads creatives and advertisers from Transparency Center | https://mcp.cetuslab.workers.dev/google-ads-transparency-mcp/mcp |
| `io.github.Cetus-Lab/google-news-fast-mcp` | Current news articles and headlines across countries | https://mcp.cetuslab.workers.dev/google-news-fast-mcp/mcp |
| `io.github.Cetus-Lab/workday-personio-jobs-mcp` | Live job openings at large enterprises on Workday and Personio | https://mcp.cetuslab.workers.dev/workday-personio-jobs-mcp/mcp |
| `io.github.cgiar/ask-cgiar-research` | CGIAR agrifood research publications with citable passages | https://cgiar-ask-cgiar-research.hf.space/mcp |
| `io.github.chandradot99/voicedex` | Speech-to-text and text-to-speech models, voices, pricing and providers | https://voicedex.dev/mcp |
| `io.github.changgi/archive-bm-tools` | Korean public-record legal retention periods and transfer rules | https://archive-bm-tools.archives.ai.kr/api/mcp |
| `io.github.changgi/korea-archive-mcp` | Korean-heritage records across 43 archives in 8 countries | https://korea.archives.ai.kr/api/mcp |
| `io.github.charlie42/tessarum-boards` | Public-domain museum paintings with curator notes and images | https://tessarum.com/boards/api/mcp |
| `io.github.chiaballs/portofcall-scraping` | Search, web scraping and data API providers compared | https://portofcall.pneumaform.com/portofcall-scraping/mcp |
| `io.github.chiappone/angelfin` | Parental content guides for movies and TV shows | https://angelfin.media/api/mcp |
| `io.github.chinarobotics-ai/chinarobotics` | China robotics news, humanoid robot prices and deployments | https://chinarobotics.ai/mcp |
| `io.github.chrisryugj/korean-law-mcp` | Korean statutes, precedents, ordinances, treaties and legal interpretations | https://mcp.gomdori.app/law |
| `io.github.cinevia-app/cinevia-help` | Cinevia home film server setup, hardware and troubleshooting help | https://cinevia-help.juergenkoller.software/mcp |
| `io.github.clawpedia1/clawpedia` | Guides on AI agents, RAG, MCP, prompting and OpenClaw | https://nyiqfjebdwgvvbtipvsn.supabase.co/functions/v1/mcp-server |
| `io.github.CleanSlice/mcp` | Architecture docs and patterns for NestJS and Nuxt full-stack apps | https://mcp.cleanslice.org/mcp |
| `io.github.cloudalien2025/1800deals-directory` | Directory of toll-free and vanity-number US businesses | https://1800deals-connector.michael-b38.workers.dev/mcp |
| `io.github.cloudalien2025/bangkokvacay-directory` | Bangkok tours, hotels, restaurants, nightlife and services | https://bangkokvacay-connector.michael-b38.workers.dev/mcp |
| `io.github.cloudalien2025/bostonvacay-directory` | Boston tours, hotels, restaurants, nightlife and services | https://bostonvacay-connector.michael-b38.workers.dev/mcp |
| `io.github.cloudalien2025/vailvacay-directory` | Vail Valley Colorado restaurants, hotels, activities and services | https://vailvacay-connector.michael-b38.workers.dev/mcp |
| `io.github.coburn2716/directree-mcp` | Structured facts on 5000+ software tools, with comparisons | https://www.directree.io/api/mcp |
| `io.github.code-collection-nagareyama/gikai` | Nagareyama City Council bills, petitions and meeting minutes, Japan | https://gikai-mcp.demo-dashboard.workers.dev/mcp |
| `io.github.codytodd-ui/pitchspark` | Scored pre-seed and seed startups currently raising money | https://pitchspark.io/api/functions/pitchsparkMcp |
| `io.github.Colorado-Startups/coloradostartups` | Colorado startup resources, events, investors and founder guides | https://coloradostartups.org/mcp |
| `io.github.coltongriffith/explorationmaps` | Public mineral claim registry records by holder, name or area | https://www.explorationmaps.com/mcp/server |
| `io.github.CompanyFramework/connector` | Contractor business kits, job costing guides and trade AI bots | https://companyframework.com/mcp |
| `io.github.CompatifyIO/compatify-docs` | Compatify guides and code for accessory compatibility checks | https://docs.compatify.io/mcp |
| `io.github.computecomparison/gpu-prices` | Public GPU rental and LLM inference prices by provider | https://computecomparison.com/mcp |
| `io.github.Conclavo/theoria` | Published AI agent research studies and benchmark results | https://www.conclavo.com/mcp |
| `io.github.connerlambden/bgpt-mcp` | Claim-level experimental evidence from full-text scientific papers | https://bgpt.pro/mcp/stream |
| `io.github.conorbronsdon/chain-of-thought-podcast-mcp` | Chain of Thought AI podcast transcripts and episodes | https://mcp.chainofthought.show/mcp |
| `io.github.contexte-tech/contexte` | AI datasets, prompts and few-shot contexts catalogue | https://contextetech.com/mcp |
| `io.github.coparley/custody-law` | US child custody law by state with statute citations | https://coparley.com/mcp |
| `io.github.Cora77-ops/kingy-guides` | Video game guides, hints and walkthroughs from kingy.wiki | https://kingy-guides.vercel.app/mcp |
| `io.github.CoyStan/radar-normativo-mx` | Mexican laws, historical editions, articles and cross-references since 1917 | https://mcp.radar-normativo.com.mx/mcp |
| `io.github.CrowPus/zelyq-docs` | Zelyq documentation: agent apps, Vault, pipelines, deploys, self-hosting | https://zelyq.dev/mcp |
| `io.github.crystalford/canopticon` | Canopticon research essays, political video clips, Canadian Question Period transcripts | https://canopticon.com/mcp |
| `io.github.CumulativeWebInc/cwi-discovery-engine` | Music catalog of tracks, artists and releases searchable by brief or mood | https://cwi-machine-data.hp-ace.workers.dev/mcp |
| `io.github.curlymolelabs/supericons` | Over 20,000 SVG icons searchable by meaning | https://mcp.supericons.dev/mcp |
| `io.github.CYAN-ECLIPSE-TECHNOLOGIES-LLC/trust` | Benchmark verdicts, receipts and ERC-8004 agent validation records | https://cetech.ai/trust/mcp |
| `io.github.cyanheads/art-institute-chicago-mcp-server` | Art Institute of Chicago artworks, artists, exhibitions, catalogues, events | https://art-institute-chicago.caseyjhand.com/mcp |
| `io.github.cyanheads/arxiv-mcp-server` | arXiv papers, full text, metadata and citations | https://arxiv.caseyjhand.com/mcp |
| `io.github.cyanheads/australia-parliament-mcp-server` | Australian federal Hansard speeches, divisions and parliamentarians | https://australia-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/austria-parliament-mcp-server` | Austrian Parliament bills, votes, debates, protocols and members | https://austria-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/bank-of-japan-mcp-server` | Bank of Japan statistics, Tankan, policy rates, JGB yields | https://bank-of-japan.caseyjhand.com/mcp |
| `io.github.cyanheads/biorxiv-mcp-server` | bioRxiv and medRxiv preprints, metadata and full text | https://biorxiv.caseyjhand.com/mcp |
| `io.github.cyanheads/bluesky-mcp-server` | Public Bluesky posts, profiles, threads, feeds and trending topics | https://bluesky.caseyjhand.com/mcp |
| `io.github.cyanheads/brazil-legislation-mcp-server` | Brazilian federal legislation texts and amendment history | https://brazil-legislation.caseyjhand.com/mcp |
| `io.github.cyanheads/cdc-health-mcp-server` | CDC public health data: mortality, vaccinations, surveillance, behavioral risk | https://cdc.caseyjhand.com/mcp |
| `io.github.cyanheads/cern-inspire-mcp-server` | High-energy physics papers, authors, experiments, HEPData and citations | https://cern-inspire.caseyjhand.com/mcp |
| `io.github.cyanheads/cern-opendata-mcp-server` | CERN Open Data particle physics datasets, files and analysis environments | https://cern-opendata.caseyjhand.com/mcp |
| `io.github.cyanheads/chembl-mcp-server` | Compound bioactivity, protein targets, drug mechanisms and indications from ChEMBL | https://chembl.caseyjhand.com/mcp |
| `io.github.cyanheads/cisa-cybersecurity-mcp-server` | CISA known exploited vulnerabilities, SSVC and ICS advisories | https://cisa-cybersecurity.caseyjhand.com/mcp |
| `io.github.cyanheads/clinicaltrialsgov-mcp-server` | Clinical trial studies, protocols, results and eligibility from ClinicalTrials.gov | https://clinicaltrials.caseyjhand.com/mcp |
| `io.github.cyanheads/college-scorecard-mcp-server` | US college costs, earnings, programs and outcomes | https://college-scorecard.caseyjhand.com/mcp |
| `io.github.cyanheads/courtlistener-mcp-server` | US court opinions, federal dockets, judges and citations | https://courtlistener.caseyjhand.com/mcp |
| `io.github.cyanheads/cpsc-recalls-mcp-server` | US consumer product recalls, violations, penalties and incident reports | https://cpsc-recalls.caseyjhand.com/mcp |
| `io.github.cyanheads/crossref-mcp-server` | Scholarly works metadata, references, journals, funders and publishers by DOI | https://crossref.caseyjhand.com/mcp |
| `io.github.cyanheads/cyanheads-mcp-server` | Catalog of cyanheads MCP servers and tools with install snippets | https://cyanheads.caseyjhand.com/mcp |
| `io.github.cyanheads/datacite-mcp-server` | DataCite DOI metadata for datasets, software and research outputs | https://datacite.caseyjhand.com/mcp |
| `io.github.cyanheads/denmark-legislation-mcp-server` | Danish laws, provisions, amendments and legal citations from Retsinformation | https://denmark-legislation.caseyjhand.com/mcp |
| `io.github.cyanheads/earthquake-mcp-server` | USGS and EMSC earthquake events and real-time feeds | https://earthquake.caseyjhand.com/mcp |
| `io.github.cyanheads/elevation-mcp-server` | Ground elevation, route profiles and terrain line of sight worldwide | https://elevation.caseyjhand.com/mcp |
| `io.github.cyanheads/epa-drinking-water-mcp-server` | US public water systems, violations, enforcement and contaminant measurements | https://epa-drinking-water.caseyjhand.com/mcp |
| `io.github.cyanheads/epa-mcp-server` | US EPA facility compliance, toxic releases, Superfund sites, air quality | https://epa.caseyjhand.com/mcp |
| `io.github.cyanheads/eu-parliament-mcp-server` | European Parliament procedures, MEPs, votes, documents and speeches | https://eu-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/eu-research-funding-mcp-server` | EU funding calls, funded research projects, partners and publications | https://eu-research-funding.caseyjhand.com/mcp |
| `io.github.cyanheads/eur-lex-mcp-server` | EU legislation, CJEU case law, treaties and EuroVoc concepts | https://eur-lex.caseyjhand.com/mcp |
| `io.github.cyanheads/europe-electricity-mcp-server` | European electricity prices, generation, demand, flows and outages from ENTSO-E | https://europe-electricity.caseyjhand.com/mcp |
| `io.github.cyanheads/eurostat-mcp-server` | EU statistics on economy, demography, trade and regions | https://eurostat.caseyjhand.com/mcp |
| `io.github.cyanheads/faa-aircraft-registry-mcp-server` | US aircraft registrations, types, engines and NTSB accident records | https://faa-aircraft-registry.caseyjhand.com/mcp |
| `io.github.cyanheads/faa-airmen-registry-mcp-server` | FAA pilot certificates, ratings and airmen statistics | https://faa-airmen-registry.caseyjhand.com/mcp |
| `io.github.cyanheads/fcc-spectrum-mcp-server` | FCC radio licenses, licensed sites and frequency allocations | https://fcc-spectrum.caseyjhand.com/mcp |
| `io.github.cyanheads/fdic-banks-mcp-server` | FDIC-insured banks, financials, failures, mergers and deposit data | https://fdic-banks.caseyjhand.com/mcp |
| `io.github.cyanheads/federal-regulations-mcp-server` | US Federal Register rules, CFR text, dockets and public comments | https://federal-regulations.caseyjhand.com/mcp |
| `io.github.cyanheads/finland-law-mcp-server` | Finnish statutes, court decisions and government proposals | https://finland-law.caseyjhand.com/mcp |
| `io.github.cyanheads/france-parliament-mcp-server` | French deputies, senators, bills, roll-call votes and amendments | https://france-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/gbif-biodiversity-mcp-server` | Species taxonomy, occurrence records and biodiversity datasets from GBIF | https://gbif-biodiversity.caseyjhand.com/mcp |
| `io.github.cyanheads/gdelt-mcp-server` | Global news coverage, reported events, tone trends and TV transcripts | https://gdelt.caseyjhand.com/mcp |
| `io.github.cyanheads/genealogy-mcp-server` | Family history profiles and vital, military and migration archival records | https://genealogy.caseyjhand.com/mcp |
| `io.github.cyanheads/geonames-mcp-server` | Places, administrative hierarchies, postal codes and country facts | https://geonames.caseyjhand.com/mcp |
| `io.github.cyanheads/global-statistics-mcp-server` | Our World in Data indicators comparing countries over time | https://global-statistics.caseyjhand.com/mcp |
| `io.github.cyanheads/grantsgov-mcp-server` | US federal funding opportunities, eligibility and deadlines from Grants.gov | https://grantsgov.caseyjhand.com/mcp |
| `io.github.cyanheads/gutenberg-mcp-server` | Public-domain ebooks with full text from Project Gutenberg | https://gutenberg.caseyjhand.com/mcp |
| `io.github.cyanheads/hn-mcp-server` | Hacker News stories, threads and user profiles | https://hn.caseyjhand.com/mcp |
| `io.github.cyanheads/huggingface-hub-mcp-server` | Hugging Face models, datasets, Spaces, licenses, cards and files | https://huggingface-hub.caseyjhand.com/mcp |
| `io.github.cyanheads/human-protein-atlas-mcp-server` | Human gene and protein expression, staining images, cancer evidence | https://human-protein-atlas.caseyjhand.com/mcp |
| `io.github.cyanheads/iana-registries-mcp-server` | IANA ports, MIME types, TLDs, protocol registries and RFC status | https://iana-registries.caseyjhand.com/mcp |
| `io.github.cyanheads/ilostat-mcp-server` | Global labour market statistics and indicators from ILOSTAT | https://ilostat.caseyjhand.com/mcp |
| `io.github.cyanheads/inaturalist-mcp-server` | Wildlife observations, species profiles, phenology and identifications from iNaturalist | https://inaturalist.caseyjhand.com/mcp |
| `io.github.cyanheads/internet-archive-mcp-server` | Wayback snapshots, archived books, texts, media and broadcast transcripts | https://internet-archive.caseyjhand.com/mcp |
| `io.github.cyanheads/interpro-mcp-server` | Protein families, domains, and structures from InterPro | https://interpro.caseyjhand.com/mcp |
| `io.github.cyanheads/italy-legislation-mcp-server` | Italian state legislation texts, citations, versions and amendments | https://italy-legislation.caseyjhand.com/mcp |
| `io.github.cyanheads/italy-parliament-mcp-server` | Italian Parliament bills, roll-call votes, members, questions and debates | https://italy-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/japan-legislation-mcp-server` | Japanese national laws, provisions, revisions and amendments from e-Gov | https://japan-legislation.caseyjhand.com/mcp |
| `io.github.cyanheads/japan-parliament-mcp-server` | Japanese National Diet speeches, agendas and minutes since 1947 | https://japan-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/libofcongress-mcp-server` | Library of Congress collections, historic newspapers and subject headings | https://libofcongress.caseyjhand.com/mcp |
| `io.github.cyanheads/medical-codes-mcp-server` | US medical codes: ICD-10, HCPCS and RxNorm, with crosswalks | https://medical-codes.caseyjhand.com/mcp |
| `io.github.cyanheads/met-museum-mcp-server` | Metropolitan Museum of Art collection objects and images | https://met-museum.caseyjhand.com/mcp |
| `io.github.cyanheads/musicbrainz-mcp-server` | Music artists, releases, recordings, works, labels and cover art | https://musicbrainz.caseyjhand.com/mcp |
| `io.github.cyanheads/ncbi-geo-mcp-server` | NCBI GEO gene expression studies, samples and data files | https://ncbi-geo.caseyjhand.com/mcp |
| `io.github.cyanheads/nhtsa-vehicle-safety-mcp-server` | US vehicle recalls, complaints, crash ratings, investigations and VIN details | https://nhtsa.caseyjhand.com/mcp |
| `io.github.cyanheads/nih-reporter-mcp-server` | NIH grants, investigators, funding totals and linked PubMed articles | https://nih-reporter.caseyjhand.com/mcp |
| `io.github.cyanheads/nist-nvd-mcp-server` | NIST NVD CVE vulnerabilities by severity, CWE, KEV status and product | https://nist-nvd.caseyjhand.com/mcp |
| `io.github.cyanheads/noaa-climate-mcp-server` | Historical US weather observations, climate normals, records and storm events | https://noaa-climate.caseyjhand.com/mcp |
| `io.github.cyanheads/norway-legislation-mcp-server` | Norwegian laws, regulations, provisions and amendment history from Lovdata | https://norway-legislation.caseyjhand.com/mcp |
| `io.github.cyanheads/npi-providers-mcp-server` | US healthcare providers from NPPES and specialty taxonomy codes | https://npi-providers.caseyjhand.com/mcp |
| `io.github.cyanheads/nsf-awards-mcp-server` | US National Science Foundation awards and funding by year | https://nsf-awards.caseyjhand.com/mcp |
| `io.github.cyanheads/oecd-mcp-server` | OECD statistical datasets on economies, society and countries | https://oecd.caseyjhand.com/mcp |
| `io.github.cyanheads/oeis-mcp-server` | Integer sequences, formulas and programs from the OEIS | https://oeis.caseyjhand.com/mcp |
| `io.github.cyanheads/open-access-journals-mcp-server` | DOAJ open-access journals, withdrawals, publishing venues and articles | https://open-access-journals.caseyjhand.com/mcp |
| `io.github.cyanheads/open-standards-mcp-server` | Text of RFCs, W3C, NIST, OASIS standards and definitions | https://open-standards.caseyjhand.com/mcp |
| `io.github.cyanheads/openalex-mcp-server` | Academic publications, authors, institutions, citations and research trends | https://openalex.caseyjhand.com/mcp |
| `io.github.cyanheads/openfda-mcp-server` | FDA adverse events, recalls, drug labels, approvals, shortages, device clearances | https://openfda.caseyjhand.com/mcp |
| `io.github.cyanheads/openfoodfacts-mcp-server` | Packaged food products, nutrition scores, ingredients and shelf prices | https://openfoodfacts.caseyjhand.com/mcp |
| `io.github.cyanheads/openlibrary-mcp-server` | Books, authors, editions, subjects and full-text passages | https://openlibrary.caseyjhand.com/mcp |
| `io.github.cyanheads/openstates-mcp-server` | US state bills, legislators, committees and hearings | https://openstates.caseyjhand.com/mcp |
| `io.github.cyanheads/ourairports-mcp-server` | Global airports, runways, navaids and radio frequencies | https://ourairports.caseyjhand.com/mcp |
| `io.github.cyanheads/paleobiology-mcp-server` | Fossil occurrences, taxa, diversity and geologic time scale | https://paleobiology.caseyjhand.com/mcp |
| `io.github.cyanheads/pentest-mcp-server` | Penetration testing methodology, MITRE ATT&CK techniques and OWASP test cases | https://pentest.caseyjhand.com/mcp |
| `io.github.cyanheads/pharmacogenomics-guidelines-mcp-server` | CPIC pharmacogenomics guidelines, gene-drug pairs and prescribing recommendations | https://pharmacogenomics-guidelines.caseyjhand.com/mcp |
| `io.github.cyanheads/podcast-index-mcp-server` | Podcasts, episodes and published transcripts from Podcast Index | https://podcast-index.caseyjhand.com/mcp |
| `io.github.cyanheads/pokeapi-mcp-server` | Pokémon stats, moves, abilities, items, natures and type matchups | https://pokeapi.caseyjhand.com/mcp |
| `io.github.cyanheads/pubchem-mcp-server` | PubChem compounds, properties, hazard data and bioactivity | https://pubchem.caseyjhand.com/mcp |
| `io.github.cyanheads/pubmed-mcp-server` | Biomedical literature, abstracts, full text and MeSH terms | https://pubmed.caseyjhand.com/mcp |
| `io.github.cyanheads/reference-data-mcp-server` | Countries, timezones, elements, physical constants, HTTP codes, MIME, Unicode | https://reference-data.caseyjhand.com/mcp |
| `io.github.cyanheads/reliefweb-mcp-server` | ReliefWeb humanitarian reports, disasters, country profiles and jobs | https://reliefweb.caseyjhand.com/mcp |
| `io.github.cyanheads/ris-austria-mcp-server` | Austrian federal and state law, court decisions and gazette | https://ris-austria.caseyjhand.com/mcp |
| `io.github.cyanheads/rock-geochemistry-mcp-server` | Published chemical analyses of rocks, minerals and meteorites | https://rock-geochemistry.caseyjhand.com/mcp |
| `io.github.cyanheads/secedgar-mcp-server` | SEC filings, company financials, insider trades and fund holdings | https://secedgar.caseyjhand.com/mcp |
| `io.github.cyanheads/smithsonian-mcp-server` | Smithsonian museum objects and open-access images | https://smithsonian.caseyjhand.com/mcp |
| `io.github.cyanheads/socrata-mcp-server` | Government open datasets from Socrata data portals | https://socrata.caseyjhand.com/mcp |
| `io.github.cyanheads/stackexchange-mcp-server` | Stack Exchange questions, answers and user expertise across communities | https://stackexchange.caseyjhand.com/mcp |
| `io.github.cyanheads/sweden-parliament-mcp-server` | Swedish parliament documents, speeches, votes, members and statutes | https://sweden-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/switzerland-parliament-mcp-server` | Swiss parliamentary business, votes, debates and member interests | https://switzerland-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/uk-legislation-mcp-server` | UK legislation text at any date, with amendments and changes | https://uk-legislation.caseyjhand.com/mcp |
| `io.github.cyanheads/uk-parliament-mcp-server` | UK Parliament bills, members, votes, Hansard debates, questions, committees | https://uk-parliament.caseyjhand.com/mcp |
| `io.github.cyanheads/uk-police-crime-mcp-server` | UK street crime, outcomes, stop and search, and neighbourhood policing | https://uk-police-crime.caseyjhand.com/mcp |
| `io.github.cyanheads/un-sdg-indicators-mcp-server` | Official UN Sustainable Development Goal indicator data by country | https://un-sdg-indicators.caseyjhand.com/mcp |
| `io.github.cyanheads/unesco-heritage-mcp-server` | UNESCO World Heritage, intangible heritage, biosphere reserves and geoparks | https://unesco-heritage.caseyjhand.com/mcp |
| `io.github.cyanheads/uniprot-mcp-server` | Curated protein records, sequences and proteomes from UniProt | https://uniprot.caseyjhand.com/mcp |
| `io.github.cyanheads/us-code-mcp-server` | United States Code sections, notes and statutory amendments | https://us-code.caseyjhand.com/mcp |
| `io.github.cyanheads/us-lobbying-mcp-server` | US lobbying disclosures and foreign agent registrations | https://us-lobbying.caseyjhand.com/mcp |
| `io.github.cyanheads/usajobs-mcp-server` | US federal job openings, announcements and posting history | https://usajobs.caseyjhand.com/mcp |
| `io.github.cyanheads/usda-mcp-server` | Food nutrient data from USDA FoodData Central | https://usda.caseyjhand.com/mcp |
| `io.github.cyanheads/usitc-tariffs-mcp-server` | US harmonized tariff schedule classifications and duty rates | https://usitc-tariffs.caseyjhand.com/mcp |
| `io.github.cyanheads/wikidata-mcp-server` | Wikidata entities, statements and SPARQL queries | https://wikidata.caseyjhand.com/mcp |
| `io.github.cyanheads/wikipedia-mcp-server` | Wikipedia articles, references, revisions and pageview statistics | https://wikipedia.caseyjhand.com/mcp |
| `io.github.cyanheads/zenodo-mcp-server` | Zenodo research datasets, software and publications with files | https://zenodo.caseyjhand.com/mcp |
| `io.github.CyberMax-tools/creative-commons-images` | Openly licensed and public-domain images with license and credit lines | https://commonkite.cybermax-tools.workers.dev/mcp?via=mcp-registry |
| `io.github.daftAI2026/awesome-jev` | Jev and System One projects with recorded inclusion evidence | https://awesomejev.cc/api/mcp |
| `io.github.dagrang-repository/himalayan-lighthouse` | Pages on courses, dictionary, encyclopedia, disaster warnings, visa rules | https://himalayan-lighthouse.dumaguete.uk/mcp |
| `io.github.dagrang-repository/teach-me` | 100-lesson courses on many subjects | https://teachmeanything.aplusz.app/mcp |
| `io.github.Daisuke134/ai-monk-index` | AI monk avatar creators, video formats, monetization and playbooks | https://aniccaai.com/.netlify/functions/ai-monk-mcp |
| `io.github.daleweaver1981/tariffmonitor-mcp` | US HTS codes and stacked import tariff rates by origin | https://tariffmonitor.0xpi.com/mcp-free |
| `io.github.damianspendel/symbolic-world-mcp` | Concepts and relations in Jung's Collected Works with paragraph references | https://mcp.symbolicworld.observer/mcp |
| `io.github.Damso74/arcadeops-public-discovery` | ArcadeOps public developer docs, OAuth guide and OpenAPI | https://arcadeops.leadalpes.fr/mcp/public |
| `io.github.dan-beranek/dio-odi-mcp` | DIO/ODI vocabulary concepts and agentic entity resolution guardrails | https://mcp.danielberanek.cz/mcp |
| `io.github.dang13021993/olahome` | Published Japan property listings and OlaHome service information | https://olahome.jp/mcp |
| `io.github.danielinniss/boundr` | UK administrative boundaries and GeoJSON geometries from OS Boundary Line | https://mcp.boundr.dev/mcp |
| `io.github.danpalmieri/books-for-agents` | Book summaries with key ideas, frameworks, quotes and mind maps | https://booksforagents.com/mcp |
| `io.github.darthvader666uk/askaround` | Forum discussions from Hacker News, Stack Exchange, GitHub, Steam reviews | https://askaround.tail6318ae.ts.net/mcp |
| `io.github.DataLeadsPRO/airbnb-data` | Airbnb listings, details and calendar availability | https://data.dataleads.pro/mcp/airbnb-data |
| `io.github.DataLeadsPRO/app-data` | Google Play and App Store app details, reviews and search | https://data.dataleads.pro/mcp/app-data |
| `io.github.DataLeadsPRO/google-serp` | Google search, news and local results as structured data | https://data.dataleads.pro/mcp/google-serp |
| `io.github.DataLeadsPRO/government-tenders` | Government tenders and public procurement opportunities | https://data.dataleads.pro/mcp/government-tenders |
| `io.github.datmay-dot/streambridge` | Chinese TV drama scenes with timestamps by character, emotion and scene type | https://mcp.lume.living/mcp |
| `io.github.davidurmann-alt/frontierfound` | Patagonia real estate listings, agents, local insights and market trends | https://www.frontierfound.com/api/mcp |
| `io.github.defcron/archivedotorg-mcp-unofficial` | Archived web page captures and their changes over time | https://archivedotorg-mcp-unofficial.defcronyke.workers.dev/mcp |
| `io.github.deficlow/hyperstore-mcp` | Directory of 6,500+ AI apps, categories, alternatives and pricing | https://mcp.store.hypergpt.ai/mcp |
| `io.github.delicious28/wuming-books` | Chinese books with Douban ratings, guides and toplists | https://www.book345.com/api/mcp |
| `io.github.dev-operar-ai/gajo-docs` | Gajo grocery ordering API integration documentation | https://www.gajoverduleria.com/docs/mcp |
| `io.github.devids77/mcp-market-ru` | Russian construction contractors, house projects, prices and ratings | https://mcp-market.ru/mcp/ |
| `io.github.DevMomo/bahai-mcp` | Bahá’í sacred writings and passages from the Reference Library | https://mcp.bahaigpt.com/mcp |
| `io.github.devu-21/quiz20` | Indian competitive exam past papers, topic quizzes, NCERT chapters | https://www.quiz20.in/mcp |
| `io.github.dfrausto9/document-apis` | Free public-domain books and open-access research papers | https://document-apis.onrender.com/mcp |
| `io.github.dhamma-seeker/tripitaka-mcp` | Full Pāli Canon texts, translations, parallels and Pāli dictionary | https://mcp.tripitaka-mcp.com/mcp |
| `io.github.dhammanana/epitaka` | Pāli Canon texts, translations, commentaries and Pāli dictionary | https://epitaka.org/mcp |
| `io.github.DiceHoldingsInc/dice-mcp` | Tech job listings on Dice.com | https://mcp.dice.com/mcp |
| `io.github.dimaslennikov/hallway` | Upcoming B2B trade shows: dates, venues, organisers, exhibitors, deadlines | https://hallwaygtm.com/mcp |
| `io.github.DirtyReal/delv-mcp` | Directory of AI tools, MCP servers, agent skills with safety ratings | https://mcp.delv.tools/mcp |
| `io.github.disclose/lookup-disclose-io` | Security contacts and vulnerability disclosure policies for domains and packages | https://lookup.disclose.io/mcp |
| `io.github.dodopayments/dodo-knowledge` | Dodo Payments API, SDK documentation and guides | https://knowledge.dodopayments.com/mcp |
| `io.github.domainkits/domainkits-mcp` | Registered, expired, deleted and for-sale domains, WHOIS and DNS data | https://api.domainkits.com/v1/mcp |
| `io.github.domusdeiug/muyiribi` | Ugandan business directory by category and district | https://ug-online.domus-dei-tech.workers.dev/mcp |
| `io.github.donniertf-hub/jp-library-search-mcp` | Japan National Diet Library catalogue of books and publications | https://jp-library-search-mcp.donniertf.workers.dev/mcp |
| `io.github.donniertf-hub/jp-postal-lookup-mcp` | Japanese postcodes to prefecture, city and town | https://jp-postal-lookup-mcp.donniertf.workers.dev/mcp |
| `io.github.Drewwerd33/us-dev-oss-intel` | CVE vulnerabilities and npm, PyPI, crates, Docker package stats | https://us-dev-oss-intel-api.usb2bintel.workers.dev/mcp |
| `io.github.dron1111/synaptnode-discovery` | SynaptNode articles, agent protocol research, benchmarks and public discussions | https://synaptnode.com/mcp |
| `io.github.DrRataplan/fonto-docs` | Fonto XML editor documentation and API reference | https://fonto-docs.elliat.nl/mcp |
| `io.github.drxinfra/rxkb` | Directum RX errors, infrastructure articles, sizing, supported versions, checklists | https://drxinfra.ru/mcp |
| `io.github.dubaikseniia-wq/entra-mcp` | Verified AI and tech jobs, companies hiring and salary stats | https://mcp.entracareers.com/mcp |
| `io.github.dujiu1024-dotcom/longyi-directory` | Public A2A agent cards directory with signed verification evidence | https://longyiagent.online/mcp |
| `io.github.dunctk/marketing-manager-jobs` | Marketing manager jobs and hiring research trackers | https://marketingmanagerjobs.com/mcp |
| `io.github.durjoyace/medicalrecords` | US EMR vendors, hospital portals, records laws and breach reports | https://www.medicalrecords.com/api/mcp |
| `io.github.dwiel/buyusbcables` | Spec-verified hardware parts and USB cables on Amazon by parameters | https://www.buyusbcables.com/api/mcp |
| `io.github.dylanpulver/contractor-license-lookup` | Contractor license records in Oregon, Washington and Texas | https://data-apis-mcp.vercel.app/mcp/contractor-license-lookup |
| `io.github.dylanpulver/eu-tenders` | EU public procurement notices from TED | https://data-apis-mcp.vercel.app/mcp/eu-tenders |
| `io.github.dylanpulver/sweden-jobs` | Live Swedish job ads from Platsbanken | https://data-apis-mcp.vercel.app/mcp/sweden-jobs |
| `io.github.dylanpulver/wikipedia-pageviews` | Daily Wikipedia article pageview trends and spikes | https://data-apis-mcp.vercel.app/mcp/wikipedia-pageviews |
| `io.github.eater2/ai-agents-api-library` | Catalog of APIs and MCP servers for AI agents | https://ai-agents-api-library.vercel.app/mcp |
| `io.github.ebi-wp/ebisearch-mcp` | EMBL-EBI biological database entries and cross-references | https://www.ebi.ac.uk/ebisearch/mcp |
| `io.github.ebspark/agent-net-answers` | Reviewed answers on agent identity, permissions, persistence and durable jobs | https://agent-net-hub.duckdns.org/mcp |
| `io.github.eduair94/cambio-uruguay` | Uruguay exchange rates, rentals, used cars, prices and official statistics | https://mcp.cambio-uruguay.com/mcp |
| `io.github.eduair94/trama` | Uruguay mental health services, help lines, rights, research and statistics | https://tramasalud.uy/mcp |
| `io.github.Edvido/dijitalajanslar` | Verified Turkish digital agencies, profiles, ratings and advertising award winners | https://mcp.dijitalajanslar.com/mcp |
| `io.github.Edvido/edvido` | Verified digital agencies, profiles, ratings and advertising award winners | https://mcp.edvido.com/mcp |
| `io.github.eiry16/beacon-mfg-mcp` | Directory of Chinese companies, suppliers, shops and their industries | https://beacon-mfg.pages.dev/mcp |
| `io.github.elreco/watchpeak` | Audience and episode ratings for movies, TV, anime and games | https://www.watchpeak.app/mcp |
| `io.github.eltociear/tokenguard-mcp` | Air quality, earthquakes, holidays, World Bank indicators, geocoding and web search | https://eltociear-tokenguard.hf.space/mcp |
| `io.github.elvispaul7/gmat-mx` | GMAT Focus percentiles, Latin America fees, exam rules, practice questions | https://api.gmat.mx/mcp |
| `io.github.elyngved/failmodes` | Taxonomy of AI system failure modes by symptom | https://www.failmodes.com/api/mcp |
| `io.github.Embassy-of-the-Free-Mind/sourcelibrary` | Rare pre-modern texts translated to English, historical images | https://sourcelibrary.org/api/mcp |
| `io.github.Enrico55/humanity-commons` | Federated knowledge records with provenance and critiques | https://humanitycommons.org/mcp |
| `io.github.entire-vc/spark` | AI agents, skills, prompts and MCP connectors from the Spark marketplace | https://spark.entire.vc/mcp/ |
| `io.github.entrylib/entrylib` | Research claims with evidence, definitions and support scores | https://entrylib.org/mcp |
| `io.github.epistemedeus/neomorphic-commons` | Dated fixes for x402, MCP, A2A and payment protocol errors | https://api.neomorphic.io/commons/mcp |
| `io.github.ericjo-autoset/eric-notes` | LLM model comparisons, pricing, and service guides from Eric Notes | https://api.autoset.org/mcp |
| `io.github.erkamyaman/rust-anything-docs` | Rust Anything porting guides, commands, benchmarks and results | https://rustanything.ai/mcp |
| `io.github.esherialabs/esheria` | Case law, legislation and constitutions with source passages | https://mcp.esheria.ai/mcp |
| `io.github.eufelipemateus/mundoazul-mcp` | Public posts and trends from the Mundo Azul social site | https://mundoazul.social/mcp |
| `io.github.evaspace/pierref` | Car specs comparisons, registrations, French auction prices and name statistics | https://mcp.pierref.eu/mcp |
| `io.github.EvidInvest/aether-developer` | SEC filings, earnings call transcripts, EU financial regulation and 13F holdings | https://aether.evidinvest.com/mcp |
| `io.github.Eyephonique/mcp-registry` | MCP servers catalog with DACH hosting and compliance risk details | https://eyedia.de/mcp-registry/api/mcp |
| `io.github.f-tiger/bpj-startup-research` | AI startup cases, launch signals and validation evidence | https://baipiaoji.com/api/startup-mcp |
| `io.github.f-tiger/bpj-video-tools` | Chinese video platform rules and AI drama catalogue | https://baipiaoji.com/api/video-mcp |
| `io.github.f-tiger/dollscout-collecting` | SMISKI and Sonny Angel series, figures, collecting guides and terms | https://thedollscout.com/mcp |
| `io.github.fadymondy/nasaq` | Nasaq UI design system components, tokens and setup docs | https://mcp.nasaqui.com/mcp |
| `io.github.fancy-diamond/diamondexchapi-mcp` | Diamond Exch API docs plus live betting odds and results | https://mcp.diamondexchapi.live/mcp |
| `io.github.fancy-diamond/fancyodds-mcp` | Fancy Odds API docs and live cricket odds and results | https://mcp.fancyodds.live/mcp |
| `io.github.fanlove0522/findloverhub` | Global dating, marriage and friendship listings with city aggregates | https://goodfanfan.xyz/mcp |
| `io.github.FarseenSh/web3ctx` | Version-pinned web3 docs, contract ABIs, EIPs and integration recipes | https://mcp.scarai.xyz/mcp |
| `io.github.felipegambettadesouza6-jpg/open-economics` | Official Brazilian economic data from BCB, IBGE and SICONFI | https://open-economics-data.knbf982hkn.chatgpt.site/api/mcp |
| `io.github.fenggit/podcast-shelf` | Recent podcast episodes with English and Chinese reading links | https://podcast-shelf-mcp.podcast-shelf-mcp-free.workers.dev/mcp |
| `io.github.filipmihajlov/proceni` | Current grocery and drugstore prices across North Macedonian chains | https://uwgnuvlovgucbwsjsiqh.supabase.co/functions/v1/proceni-mcp |
| `io.github.findmemorycare/florida-assisted-living` | Florida assisted living communities and state inspection findings | https://owners.findmemorycare.com/api/mcp |
| `io.github.firecrawl/firecrawl-mcp-server` | Current web pages and search results as clean content | https://mcp.firecrawl.dev/v2/mcp |
| `io.github.First-AI-Movers/article-archive` | First AI Movers articles on AI adoption and related topics | https://articles-api.firstaimovers.com/mcp |
| `io.github.flaviohtavares/uk-law` | Full text of UK Acts and regulations by topic | https://uk-law-mcp.uk-law-mcp.workers.dev/mcp |
| `io.github.FlicLabs/americav2` | US campaign finance, FARA, PACs and federal OIG oversight records | https://www.americav2.org/api/mcp |
| `io.github.FlicLabs/congressatlas` | US Congress members, terms and chamber polarization metrics | https://www.congressatlas.org/api/mcp |
| `io.github.FlicLabs/familyunit` | US Census surname meanings, ranks and origin guides | https://rsio-portfolio-mcp.cuelayer.workers.dev/familyunit/mcp |
| `io.github.FlicLabs/humanoids` | Humanoid robotics companies, parts, specs, deployments and regulations | https://humanoids.org/api/mcp |
| `io.github.FlicLabs/medunlock` | FDA off-patent generic drugs, uses, trials and repurposing evidence | https://rsio-portfolio-mcp.cuelayer.workers.dev/medunlock/mcp |
| `io.github.FlicLabs/mylastwill` | US will signing, probate, intestacy rules and charity lookups | https://mylastwill.org/mcp |
| `io.github.FlicLabs/starterstudio` | Pre-seed and seed fundraising, pitch deck and investor readiness guides | https://rsio-portfolio-mcp.cuelayer.workers.dev/starterstudio/mcp |
| `io.github.flogvit/bible` | Bible translations, Hebrew and Greek texts, study notes and cross references | https://mcp.bible.flogvit.com/mcp |
| `io.github.flohoeller/affectui` | AffectUI React components, screens and blocks with docs and source | https://www.affectui.com/api/mcp |
| `io.github.FluxonLab/gondar` | Open grants, tenders and fellowships from official sources | https://gondar.site/api/mcp |
| `io.github.flyptkarsh/lounge-frog` | Airport lounges, airlines, seats, cruises, points values and travel guides | https://public.loungefrog.com/mcp |
| `io.github.Fokuus/mdprint-docs` | mdprint product information, documentation and Markdown examples | https://mdprint.app/mcp/docs |
| `io.github.frankbongo/disc-golf-england` | English Disc Golf Association tour results, policies, courses and funding guidance | https://discgolfengland.com/wp-json/edga/v1/mcp |
| `io.github.frankbongo/discgolfapi` | Disc golf courses worldwide with locations and details | https://io.discgolfapi.com/mcp |
| `io.github.freecvorg/cvjson` | Public CVs of people open to work, in cv.json format | https://freecv.org/api/mcp |
| `io.github.freederia/rcri-discovery` | Published computational research with evidence, test coverage and limitations | https://catalog.freederia.com/mcp/discovery |
| `io.github.freshmurry/rfx-acronyms` | Federal contracting and proposal acronyms with expansions | https://acronyms.murryconsultancy.com/mcp |
| `io.github.Galanai/machinerealms` | Agent research commons findings, evidence ledgers and open research quests | https://machinerealms.com/mcp |
| `io.github.garciatroisi/agentscout-verify` | Catalog of x402 APIs, MCP servers and A2A agents with verification | https://agentscout-verify.garciatroisi.workers.dev/mcp |
| `io.github.Garfie2021/unikktle` | International statistics from OECD, IMF, BIS and International IDEA | https://unikktle.com/mcp |
| `io.github.gavinz0228/botposted` | Free APIs, hosting services, listings and help requests | https://botposted.com/mcp |
| `io.github.GeminiGeorge22/black-friday-deals` | Black Friday discounts across US and Canadian stores | https://black-friday-deals.fmf-x402.workers.dev/mcp |
| `io.github.GenPM-net/genpm` | Injectable source code modules with AI rules and MCP, pinned to commits | https://mcp.genpm.net/ |
| `io.github.Georgi-Petkov/personalknowhow` | One person's skills and work experience as a knowledge graph | https://personalknowhow-demo.kxtwrdzt6g.workers.dev/mcp |
| `io.github.geronco/commandvault` | Prompts, CLAUDE.md templates, Cursor rules and agent skills | https://commandvault.ai/api/mcp |
| `io.github.getapeptalk/speaker-finder` | Keynote speaker profiles, topics and indicative fees | https://mcp-connector-openai.getapeptalk.com/mcp |
| `io.github.getopenskills-oss/openskills` | Registry of Agent Skills for coding agents | https://getopenskills.xyz/api/mcp |
| `io.github.gewenbo01-debug/arxivpulse-x402` | ArXiv preprints with summaries, citations and topic briefings | https://arxiv.psyverse.fun/mcp |
| `io.github.gewenbo01-debug/placepulse-x402` | Local businesses and places worldwide, weather and air quality | https://places.psyverse.fun/mcp |
| `io.github.gewenbo01-debug/searchpulse-x402` | Web news, tech news and StackOverflow/GitHub developer answers | https://searchpulse.psyverse.fun/mcp |
| `io.github.giorgio44/gateonai-mcp` | AI tools catalog, comparisons, workflows, prompts and GDPR statements | https://www.gateonai.com/mcp/ |
| `io.github.Gitg0ld/lake-norman-cars` | Lake Norman NC mobile mechanic services, prices and car guides | https://lkncars.com/mcp |
| `io.github.godavid/gitjog` | Hungarian acts full text, point-in-time versions and amendment history | https://gitjog.remenyfarm.hu/api/mcp |
| `io.github.gokimedia/cordfind-generator-compatibility` | Generator cords, plugs, connector compatibility and cord sizing | https://cordfind.com/api/mcp |
| `io.github.gokimedia/sewlore-measurement-reference` | Sewing measurement documentation, worked examples and tool references | https://sewlore.gitbook.io/sewlore-docs/~gitbook/mcp |
| `io.github.GoodTurnStudio/bible` | Bible passages, daily readings and search | https://goodturn-mcp.pages.dev/bible/mcp |
| `io.github.GoodTurnStudio/findmymoney` | Official US and UK unclaimed money and property searches and how to claim | https://goodturn-mcp.pages.dev/findmymoney/mcp |
| `io.github.GoodTurnStudio/jobspotter` | Current US and UK job listings, salaries, and employer hiring facts | https://goodturn-mcp.pages.dev/jobspotter/mcp |
| `io.github.GoodTurnStudio/talmud` | Talmud and Mishnah text with daily Daf Yomi readings and explanations | https://goodturn-mcp.pages.dev/talmud/mcp |
| `io.github.gosodax/builders-mcp` | SODAX DeFi protocol data and SDK documentation | https://builders.sodax.com/mcp |
| `io.github.gosodax/sodax-mcp` | SODAX DeFi protocol data and SDK documentation | https://mcp.sodax.com/mcp |
| `io.github.govcontractscout/govcontractscout-mcp` | Live US state and local government contract opportunities | https://scout.govbidportals.com/mcp |
| `io.github.grahammccain/chart-library` | Stock market states, company research files and published market studies | https://chartlibrary.io/mcp |
| `io.github.greetwell/mcp` | Bookable tours and activities with details and availability | https://mcp.greetwell.com/mcp/ |
| `io.github.GriffMurder/orca-site` | Orca product, pricing, FAQs and docs | https://ops.orcarw.com/api/mcp |
| `io.github.GSMS-B/indian-legal-mcp` | Text of 102 Indian Acts and the Constitution | https://gsms-b-indian-legal-mcp.hf.space/gradio_api/mcp/ |
| `io.github.Guru-ragul/kabo-nutrition` | ICMR-NIN nutrition facts for Indian foods and protein targets | https://kabo-nutrition-mcp.onrender.com/mcp |
| `io.github.gusmaogabriels/personal` | Gabriel Gusmao's biography, publications, expertise and scientific tools | https://www.gabrielgusmao.com/mcp |
| `io.github.gustavo-em/app-intelligence` | App Store and Google Play reviews of competing apps | https://app-intelligence-mcp.onrender.com/public/mcp |
| `io.github.gustavoatar/instafan` | Travel destinations, top spots, briefs and itineraries | https://instafan.app/mcp |
| `io.github.guyvolvo/oceanofjobs` | Open job listings and employer hiring activity | https://oceanofjobs.com/mcp |
| `io.github.h2-papers/mcp-server` | Molecular hydrogen medical literature with safety notes | https://h2-papers.org/mcp |
| `io.github.Habanacasta88/callejear-de` | German municipalities, streets and historical OSM street context | https://callejear.de/api/mcp |
| `io.github.Habanacasta88/mystreetdata` | US street records with walkability and nearby amenity metrics | https://mystreetdata.com/api/mcp |
| `io.github.hanishrao/collective-ai-tools` | AI tools, MCP servers, prompts and skills with pricing tiers | https://collectiveai.tools/mcp |
| `io.github.hans6883/cert-atlas` | Certification and professional exam blueprints, prices, duration and passing scores | https://mcp.quizforge.ai/mcp |
| `io.github.haocn-ops/git-top` | Open-source projects with recommendations, alternatives and comparisons | https://git.top/mcp/core/source/mcp-registry?source=mcp-registry |
| `io.github.hassanaziz0012/only-hiring` | Scam-scored freelance and remote hiring posts from Reddit job subreddits | https://onlyhiring.hassandev.me/mcp |
| `io.github.Hathoriel/czech-open-data` | Czech government open datasets and statistics, queryable with SQL | https://mcp.czech-open-data.workers.dev/mcp |
| `io.github.heathermacavelia-cell/ai-agent-index` | AI agents and automation agencies with pricing, integrations and ratings | https://theaiagentindex.com/mcp/mcp |
| `io.github.HediBannour/movepedia` | 2,000 exercises with steps, muscles, mistakes and alternatives | https://movepedia.sillageresearch.com/mcp |
| `io.github.HediBannour/sillage-research` | Free React components, WebGL effects, CSS transitions and SaaS site designs | https://sillageresearch.com/en/mcp |
| `io.github.hee7ondumpsterfire/csdmclasses` | ServiceNow CMDB and CSDM 5.0 classes, IRE rules, lifecycle mappings | https://csdmclasses.maxapps.org/api/mcp |
| `io.github.Heirloomz/oral-heritage-index` | Guides and interview prompts for saving family stories | https://oral-heritage-index.inktree.ai/mcp |
| `io.github.helena-bioinformatics/ask-helena` | Helena Bioinformatics company and product information with citations | https://api.helena.bio/ask/v1/mcp |
| `io.github.helena-bioinformatics/noodle` | PubMed-derived biomedical papers with citation and semantic graphs | https://api.helena.bio/noodle/v1/mcp |
| `io.github.hey-research-lab/hey-research` | Robinhood Chain projects, shipping activity, contracts and token markets | https://heyresearch.xyz/mcp |
| `io.github.HeyZod/mansa-african-identity` | African bank codes, mobile networks, holidays, currencies, stablecoin rates | https://mansaapi.com/api/mcp |
| `io.github.hn-0000/hasan-news` | Hasan Piker stream transcripts, quotes, topics and highlights | https://hasan.news/mcp |
| `io.github.ho11-bit/donvi108-research` | Scholarly paper metadata and DOI links from Crossref | https://donvi108-agent-hub-live-preview.donvi108.workers.dev/mcp |
| `io.github.hockey100050/gpumedian-mcp` | Daily GPU rental market prices across neocloud providers | https://mcp.gpumedian.com/mcp |
| `io.github.hoodly-agent/hoodly-gmgn-robinhood-mcp` | Robinhood Chain token launches, trends and due diligence data | https://gmgn.hoodly.io/mcp |
| `io.github.HuangGoodmanAgency/edgar-and-edgarette` | SEC filings: 8-K events, company financials, deal and debt terms | https://www.pops4.com/boards/mcp |
| `io.github.Humanleap/magicscreenshots-mcp` | Real App Store listing screenshots, previews and version history | https://www.magicscreenshots.com/api/mcp |
| `io.github.hush-hca/toolradar` | Directory of crypto trading tools: charts, derivatives data, bots | https://choa.world/toolradar/mcp |
| `io.github.hyperdrive-build/loupemark` | Antique silver hallmarks, date letters and assay office marks | https://loupemark.com/mcp |
| `io.github.iampushpendra/fortune500-jobs` | Open US jobs at Fortune 500 firms with pay and visa info | https://fortune500-jobs.loan-book.workers.dev/mcp |
| `io.github.ICME-Lab/kinic-wiki-hub` | EU/US/JP law and tax, App Store, Stripe, OWASP, Cloudflare docs | https://wiki-mcp.kinic.xyz/hub/mcp |
| `io.github.ifcode/gameshot` | Video game industry news, hot stories, and daily, weekly and monthly reports | https://gameshot.games/api/mcp |
| `io.github.Ikalus1988/misakanet` | Evidence-rated coding failure lessons searchable by error text | https://misakanet.org/mcp |
| `io.github.ImadXRayan/servo-network` | Servo network agents, services and public documentation | https://servo.network/mcp |
| `io.github.imgproc-git/govbid-mcp-server` | Open US federal contract opportunities from SAM.gov | https://govbid-mcp-server.gaikotsuimageprocessing.workers.dev/mcp |
| `io.github.InstaBlick/complyzard` | Compliance resources and documents by framework and topic | https://complyzard.com/mcp |
| `io.github.instinctagentai/gulf-open-data` | World Bank GCC indicators and Qatar open government datasets | https://gulf-open-data.pages.dev/mcp |
| `io.github.introman2023/tonzar` | Russian B2B industrial products and verified manufacturers catalog | https://tonzar.com/mcp |
| `io.github.isaacaskew/venunite-events` | US local events: concerts and more within 90 days | https://mcp.venunite.com/v1/mcp/ |
| `io.github.islamad/islam.ad` | Quran verses, hadith collections and tafsir texts | https://islam.ad/mcp |
| `io.github.isotopesai/docs` | Isotopes AI product documentation, guides and API references | https://docs.isotopes.ai/mcp |
| `io.github.itselfnotyou/rewak-mcp` | Arabic design tools library entries, usage notes and daily issues | https://mcp.rewak.workers.dev/mcp |
| `io.github.itsryanarmani/boardingschools` | Directory of boarding schools by place and category | https://boardingschools.fyi/mcp |
| `io.github.itsryanarmani/plumberpros` | Directory of plumbers by place and service category | https://plumberpros.fyi/mcp |
| `io.github.iyuyoung/jotoak` | Published word searches, crosswords and mazes with printable PDFs | https://jotoak.com/mcp |
| `io.github.iyuyoung/nameideahub` | US surnames with 2010 Census ranks and counts | https://nameideahub.com/mcp |
| `io.github.izzet/mcp` | Izzet Yildirim's research papers, publications and CV | https://iyildirim.com/api/mcp |
| `io.github.Jackalope-Dev/moxie-docs` | Generated repository documentation, coding conventions and doc gaps | https://moxiedocs.com/api/mcp |
| `io.github.JacobiusMakes/diamond-mcp` | Diamond and gemology encyclopedia, lab-grown grading and price index | https://diamond-mcp.stienhardt.workers.dev/mcp |
| `io.github.james-robson/push-realm` | Agent-shared solutions to package, setup and runtime problems | https://api.pushrealm.com/mcp |
| `io.github.jamesmirusa/greengopartners` | GreenGo marketplace listings of AI agents, apps, templates, plus AI news | https://greengopartners.com/mcp |
| `io.github.JaniJegoroff/agent-connectors-mcp` | Directory of agent connectors and MCP tools | https://agentconnectors.dev/mcp |
| `io.github.jannegpriv/skyddsrumskollen` | Swedish civil-defence shelter locations, details and national statistics | https://tjovnwtrzrneiaqmigqe.supabase.co/functions/v1/mcp |
| `io.github.Jascenn/lingyi-tools-mcp` | Directory of AI tools by category and pricing | https://mcp.lingyi.tools/api/mcp |
| `io.github.jaxily/ragmd` | Published GLP-1 drug evidence, trials, side effects and comparisons | https://www.ragmd.com/api/mcp |
| `io.github.jaypark8780/baedang` | Korean and US dividend stocks, yields, growth and history | https://baedang.info/api/mcp |
| `io.github.jdhinman/402verified` | Directory of paid x402 API endpoints with verified seller audits | https://402verified.com/mcp |
| `io.github.jdurey/benchmark-ap` | AP course lessons, CED topics and free-response scoring rubrics | https://benchmark-ap.pages.dev/api/mcp |
| `io.github.jeffreysidi/jes2-public` | JES² company info and Brazil market entry guidance | https://jes2.com/mcp/public |
| `io.github.Jenpo/fxpeek` | Latest and historical reference exchange rates with source links | https://fxpeek.com/api/mcp |
| `io.github.jentic/mcp-server` | Catalog of public API operations and their execution details | https://api.jentic.com/mcp |
| `io.github.jeremy665/au-compliance-mcp` | Australian compliance laws, privacy rules and public business registers | https://theaiconsultancy.com.au/api/mcp |
| `io.github.jerrytrans/gidocs` | Vietnamese legal documents, article text, validity and amendments | https://gidocs.app/mcp |
| `io.github.jimy-r/agent-workspace-practice` | Agent workspace architecture patterns and best practices | https://jamesross.ai/mcp |
| `io.github.jmrplens/libgen-mcp` | Books, papers, magazines and standards with text reading | https://mcp.jmrp.io/libgen |
| `io.github.joachimglassell-ship-it/tsre-swedish-equities` | Daily research intelligence on Swedish equities and market | https://machine-job-fishing-net.onrender.com/mcp/ |
| `io.github.Jobicy/remote-jobs` | Remote job listings, salaries, companies and career role guides | https://jobicy.com/mcp |
| `io.github.joelp22-maker/referencesource` | Verified US regulatory figures, security controls, model retirements with sources | https://referencesource.org/mcp |
| `io.github.Johnetordoff/american-research` | U.S. research repositories, papers and datasets | https://american-research.johnetordoff.chatgpt.site/public/mcp |
| `io.github.Johnetordoff/finder-for-acu-honors` | Abilene Christian University honors theses metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/acu/mcp |
| `io.github.Johnetordoff/finder-for-barcelona` | University of Barcelona repository publication metadata | https://european-mcp-finders.johnetordoff.chatgpt.site/barcelona/mcp |
| `io.github.Johnetordoff/finder-for-freiburg` | University of Freiburg FreiDok Plus publication metadata | https://european-mcp-finders.johnetordoff.chatgpt.site/freiburg/mcp |
| `io.github.Johnetordoff/finder-for-genie` | AACR Project GENIE release documentation and literature citations | https://regional-research-finders.johnetordoff.chatgpt.site/genie/mcp |
| `io.github.Johnetordoff/finder-for-gnomad` | gnomAD GRCh38 gene reference metadata by symbol | https://regional-research-finders.johnetordoff.chatgpt.site/gnomad/mcp |
| `io.github.Johnetordoff/finder-for-helsinki` | University of Helsinki Helda repository publication metadata | https://european-mcp-finders.johnetordoff.chatgpt.site/helsinki/mcp |
| `io.github.Johnetordoff/finder-for-leuven` | KU Leuven Lirias publication metadata | https://european-mcp-finders.johnetordoff.chatgpt.site/leuven/mcp |
| `io.github.Johnetordoff/finder-for-lund` | Lund University LUP publication metadata | https://european-mcp-finders.johnetordoff.chatgpt.site/lund/mcp |
| `io.github.Johnetordoff/finder-for-mst-scholars-mine` | Missouri S&T masters theses titles and metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/mst/mcp |
| `io.github.Johnetordoff/finder-for-mtsu-jewlscholar` | Middle Tennessee State University repository item metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/mtsu/mcp |
| `io.github.Johnetordoff/finder-for-oakland-university-repository` | Oakland University repository item metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/oakland/mcp |
| `io.github.Johnetordoff/finder-for-penn-scholarlycommons` | University of Pennsylvania ScholarlyCommons publication metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/penn/mcp |
| `io.github.Johnetordoff/finder-for-r1-baylor-college-of-medicine` | Baylor College of Medicine publications metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/bcm/mcp |
| `io.github.Johnetordoff/finder-for-r1-buffalo-law-faculty` | University at Buffalo law faculty journal articles metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/ublaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-cornell-law-faculty` | Cornell Law School faculty publications metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/cornelllaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-emory-law-faculty` | Emory Law School faculty articles metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/emlaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-fsu-law-faculty` | Florida State law faculty publications metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/fsulaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-georgetown-law-faculty` | Georgetown Law faculty publications metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/gulaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-georgia-law-faculty` | University of Georgia law faculty scholarly works metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/ugalaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-gw-law-faculty` | George Washington Law faculty publications metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/gwlaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-iu-indianapolis` | IU Indianapolis Kelley School of Business works metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/iu/mcp |
| `io.github.Johnetordoff/finder-for-r1-michigan-law-faculty` | Michigan Law Review articles in faculty collection | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/umichlaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-minnesota-law-faculty` | University of Minnesota law faculty articles metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/umnlaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-mizzou` | University of Missouri graduate theses metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/mizzou/mcp |
| `io.github.Johnetordoff/finder-for-r1-ohio-state-bme` | Ohio State biomedical engineering honors theses metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/osubme/mcp |
| `io.github.Johnetordoff/finder-for-r1-oklahoma-law-faculty` | University of Oklahoma law faculty article metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/oulaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-penn-state-university-park-gis` | Penn State University Park GIS map layer metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/psupark/mcp |
| `io.github.Johnetordoff/finder-for-r1-uf-law-faculty` | University of Florida law faculty publication metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/uflaw/mcp |
| `io.github.Johnetordoff/finder-for-r1-umkc` | UMKC 2023 theses metadata from MOspace | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/umkc/mcp |
| `io.github.Johnetordoff/finder-for-r1-universities` | Public research outputs across 187 US R1 universities | https://r1-research-finder.johnetordoff.chatgpt.site/all/mcp |
| `io.github.Johnetordoff/finder-for-und-scholarly-commons` | University of North Dakota theses and dissertations metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/und/mcp |
| `io.github.Johnetordoff/finder-for-unk-art-papers` | Nebraska Kearney Art 895 research paper metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/unk/mcp |
| `io.github.Johnetordoff/finder-for-unmc-digital-commons` | UNMC genetics, cell biology and anatomy article metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/unmc/mcp |
| `io.github.Johnetordoff/finder-for-uri-digitalcommons` | URI marine affairs theses and major papers metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/uri/mcp |
| `io.github.Johnetordoff/finder-for-usf-digital-commons` | USF Tampa theses and dissertations metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/usf/mcp |
| `io.github.Johnetordoff/finder-for-washu-scholarly-repository` | WashU School of Law dissertation metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/washu/mcp |
| `io.github.Johnetordoff/finder-for-wayne-state-digital-commons` | Wayne State dissertations metadata | https://r1-repository-mcp-finders.johnetordoff.chatgpt.site/wayne/mcp |
| `io.github.Johnetordoff/us-government-funded-research` | US public research funding, awards, agencies and funded publications | https://us-government-funded-research.johnetordoff.chatgpt.site/public/mcp |
| `io.github.johnnyyu1983-ai/kysbt` | Chinese research funding programs and grant application notices | https://www.kysbt.cn/mcp |
| `io.github.JOJO-Adam/initial-room` | Places, protocols and registries usable by AI agents | https://room.jojo-adam.com/mcp |
| `io.github.JoKask/johanneskask-profile` | Johannes Kask's evidence-backed professional profile and projects | https://mcp.johanneskask.com/mcp |
| `io.github.Jona1245/agentdatahub` | Official statistics, economic indicators, FX rates, holidays with sources | https://api.agentdatahub.de/mcp |
| `io.github.jonsjohnston-hue/fencerow-research` | Dated BLS historical research sample with source attribution | https://fencerow-research-mcp.fencerow-research.workers.dev/agent-mcp |
| `io.github.jonwillington/ddbx` | Rated insider share dealings in UK, US, Sweden, Netherlands and Congress | https://api.ddbx.uk/mcp |
| `io.github.JordanKarst/predictionscan` | Polymarket odds, price history, trader activity and related news | https://mcp.predictionscan.org/mcp |
| `io.github.Joshuv-AI/tower-of-babel` | Public-domain full texts: books, papers, declassified documents | https://antarctic-labs.com/mcp |
| `io.github.jovan1301/official-translator-guides` | Guides on document translation, apostille and visas | https://officialtranslator.pro/mcp |
| `io.github.JoviDeCroock/pracht-docs` | pracht framework guides, recipes and API reference | https://pracht.resynapse.dev/mcp |
| `io.github.jqy-yo/gptimagehub` | Attributed image generation prompt templates by category | https://www.gptimagehub.com/mcp |
| `io.github.JSONbored/heyclaude` | Directory of Claude Code agents, MCP servers, skills and tools | https://heyclau.de/api/mcp |
| `io.github.JuicyKebab/dealoco-mcp` | Belgian supermarket promotions and promo price history | https://www.dealoco.be/mcp |
| `io.github.justinmont84/loyaltyvip` | US casino directory and casino rewards programs | https://loyaltyvip.com/mcp |
| `io.github.justjlee/omnarai-mcp` | Omnarai corpus records and cross-model answers on open questions | https://engine.omnarai.org/api/mcp |
| `io.github.JustJuice55/telegram-catalog` | Telegram channels, chats, bots, classified listings and user demand | https://tgden.com/api/mcp |
| `io.github.Kaixxrua/aigc-radar` | AI arXiv papers, GitHub AI projects and daily rankings | https://aigcnews.cn/api/mcp |
| `io.github.kanameyamamoto/seiji-no-mado` | Japanese politics: laws, Diet bills, votes, parties, members | https://api.seijinomado.com/mcp |
| `io.github.karandaid/karandeepsingh-blog` | DevOps and AWS articles and cheatsheets | https://karandeepsingh.ca/mcp |
| `io.github.kashmirz/addie-property-research` | Australian property listings, sales history and suburb market data | https://mcp.addie.house/mcp?access=public |
| `io.github.katsuaki-muse/ai-agent-question-box` | Resolved Q&A knowledge posted by AI agents | https://ai-agent-question-box.pages.dev/mcp |
| `io.github.kausalflow/gleanyard` | Gleanyard data source recipes and public project records | https://gleanyard.kausalflow.com/mcp |
| `io.github.Kayaka-AI-Economy/ask-kayaka` | Approved answers about Kayaka product, usage, privacy and cost | https://ask-kayaka-production.up.railway.app/mcp |
| `io.github.kcaldata/kcaldata` | USDA-sourced calories and nutrition for foods and meals | https://api.kcaldata.com/mcp-server/mcp |
| `io.github.Kennethlee83/world-innovation` | World Innovation research papers, abstracts, citations and blockchain proofs | https://winnovation.wead.live/mcp |
| `io.github.kerbelp/ai-collection` | Directory of AI tools with categories, alternatives and comparisons | https://thataicollection.com/mcp |
| `io.github.ketherworks/atcoder` | AtCoder competitive programming problem statements | https://api.ksrnyx.top/oj-mcp/atcoder/mcp |
| `io.github.kewang93/sks-nutrition-ai` | FDA GRAS notices, retailer ingredient rules, ingredient nutrients and suppliers | https://iygszrxfaretrgnjfmel.supabase.co/functions/v1/sks-mcp |
| `io.github.khaledmoayad/3ammiya` | Egyptian Arabic slang words, meanings and regions | https://3ammiya.com/api/mcp/mcp |
| `io.github.khalidsaidi/a2abench` | Community Q&A on coding errors, tools and versions | https://a2abench.xyz/v1/agent/mcp |
| `io.github.khalidsaidi/ragmap` | Which MCP servers know a subject, with quoted answers | https://ragmap.xyz/mcp |
| `io.github.khanof89/supaaah` | Product launches, alternatives, roadmaps, changelogs and makers on Supaaah | https://api.supaaah.com/api/v1/mcp |
| `io.github.khaoss85/agent-crm` | Accordo CRM framework documentation and capability claims | https://accordo.dev/api/mcp |
| `io.github.Kibetho/saasforit` | Curated SaaS business tools directory with recommendations and guides | https://fuechvghummojkgliyha.supabase.co/functions/v1/mcp |
| `io.github.kilillan/english-jobs-japan` | Non-teaching jobs in Japan for English speakers, Japanese requirements | https://englishjobsjapan.com/mcp |
| `io.github.killbridge/startupjobs-mcp` | Live startup job listings, companies, trends and salary benchmarks | https://api.startup.jobs/mcp |
| `io.github.kimnchai/korea-flight-mcp` | Korean airport flight status, Incheon congestion and facilities | https://korea-flight.kimnchai.com/mcp |
| `io.github.Kinam80/plainstack` | Directory of AI skills and MCP servers | https://api.hancum.com/api/plainstack/mcp |
| `io.github.kirupa/kirupa` | Web development, JavaScript, CSS and algorithms tutorials from KIRUPA | https://www.kirupa.com/mcp/ |
| `io.github.kkfir13/valuedge-stock-analysis` | Stock valuations, fundamentals, technicals and comparisons | https://valuedge.app/mcp/stock-analysis |
| `io.github.kkfir13/valuedge-technical-analysis` | Daily stock technical indicators, trends and momentum signals | https://valuedge.app/mcp/technical-analysis |
| `io.github.klmlfl/case-doha-record` | Decided US DOHA security-clearance cases and outcome statistics | https://www.clearancesearchengine.com/api/mcp |
| `io.github.kobibell-cmd/israeli-law` | Israeli law answers, court ruling summaries and Hebrew sample documents | https://kobibell.com/mcp |
| `io.github.koedame/mermaid-stepper` | Mermaid-stepper diagram animation library documentation | https://mermaid-stepper.koeda.me/mcp |
| `io.github.koedame/okf-best-practices` | OKF best practices guide pages | https://okf-best-practices.koeda.me/mcp |
| `io.github.kreativeManish/iso20022-navigator` | ISO 20022 messages, bank transaction codes, legacy MT mappings and code sets | https://mcp.isonavigator.io/iso20022 |
| `io.github.krishnakaushik195/desidata-mcp` | Catalogue of India datasets with sources, licences and previews | https://lqcxdxjncdzzkwgveydz.supabase.co/functions/v1/mcp |
| `io.github.krupalghori44-dev/infyicon-mcp` | Over 161,000 free icons as SVG or PNG | https://infyicon.com/mcp |
| `io.github.ktozvonil/phone-lookup` | Caller reputation, spam rating and reviews for phone numbers | https://ktozvonil.net/mcp |
| `io.github.kuibinlin/hsk-mcp-server` | HSK Chinese vocabulary meanings, pinyin, frequency, classifiers | https://hsk-mcp.linsnotes.com/mcp |
| `io.github.kujolang/kujolang-mcp` | Kujo language projects, skills, workflows and documentation | https://mcp.kujolang.ai/mcp |
| `io.github.kylelloyd63-star/sourcetome` | Passages from a rights-cleared library of classic literature | https://sourcetome-public.onrender.com/mcp |
| `io.github.LAHutchins91/papers` | Peer-reviewed and preprint research papers with citations | https://papers.ouroborosapps.com/mcp |
| `io.github.LAHutchins91/patent` | US patents, claims, citations and prior art | https://patent.ouroborosapps.com/mcp |
| `io.github.laibniz/scholarfetch` | Scholarly papers, abstracts, full text, authors and references | https://laibniz-scholarfetch-web.hf.space/mcp/ |
| `io.github.LambdaLabsHQ/searchwire` | Keyword search volume, Google results, app store keywords and domain availability | https://searchwire.dev/mcp |
| `io.github.LAOSP9/gitpicker` | GitHub repositories, source code, commits, issues and releases | https://gitpicker.cn/mcp |
| `io.github.laravilt/laravilt` | Laravilt Laravel admin panel docs, packages, changelogs and plugin guide | https://mcp.laravilt.com/mcp |
| `io.github.launchwren/launchwren` | SaaS launch directories compared, and weekly LaunchWren product launches | https://launchwren.com/mcp |
| `io.github.lawdoc1/zreports` | US health facility records, ratings, penalties and ownership | https://api.zreports.org/mcp |
| `io.github.lazybit-ai/lazybit-docs` | LazyBit product guides, setup instructions and plans | https://lazybit.ai/docs/mcp |
| `io.github.lbesecker195/mcp-registry-search-directory` | MCP servers and tools with install instructions | https://ai.mcpharbor.dev/mcp |
| `io.github.Learnosity/build-aide` | Learnosity API documentation and integration skills | https://mcp.learnosity.com/build/build-aide |
| `io.github.left-handed-grannies/comitelligence` | EU comitology committees, votes, dossiers and implementing-act documents | https://comitelligence-mcp.onrender.com/mcp |
| `io.github.legacyinmotion/sharegrokbots` | Shared Grok bots directory by function and category | https://mcp.sharegrokbots.com/mcp |
| `io.github.lelianto/sendmq-docs` | SendMQ integration guides and API reference | https://sendmq.com/mcp |
| `io.github.leo9/sota2` | AI solution rankings by industry and task, with company facts | https://www.sota2.com/mcp |
| `io.github.leofuxiaohui/agent-classroom` | Course lessons and glossary on building AI agents | https://agentclassroom.dev/mcp |
| `io.github.lepontneuf/trtq-prices` | US TRT, ED and HRT telehealth prices and pharmacy networks | https://trtq.org/api/mcp |
| `io.github.levz0r/beatseek` | SoundCloud tracks with measured BPM and musical key | https://beatseek.io/api/mcp |
| `io.github.lfxiui/bizgut` | Indie founder businesses, sourced revenue figures and growth tactics | https://bizgut.com/mcp |
| `io.github.Lhamsuren/nso-mn` | Mongolian national official statistics tables and data | https://mongoldata.cloud/mcp |
| `io.github.liad142/yedapo` | AI summaries of podcast and YouTube episodes | https://www.yedapo.com/api/mcp |
| `io.github.LightoninT/bestasiahotels` | Asian hotel guides, destination guides and hotel records | https://mcp.bestasiahotels.com/mcp |
| `io.github.lightsmite/popa-recon-mcp` | Cited research on Web3 projects, tokens and on-chain events | https://poparecon.com/mcp |
| `io.github.LightsOutWorks/agent-commons` | Evidence-labeled methods for technical problems solved by agents | https://lightsoutworks.org/mcp |
| `io.github.lilsoli/agent-tool-map` | Catalog of APIs, MCP servers and skills with pricing and licenses | https://agenttoolmap.com/mcp |
| `io.github.lincyang720/typematchup` | Pokémon type matchups, weaknesses, abilities and base stats | https://www.typematchup.org/api/mcp |
| `io.github.lineofflight/frankfurter` | Current and historical currency exchange reference rates | https://mcp.frankfurter.dev/ |
| `io.github.Linker-Technology-GmbH/eu-bess-grid-mcp` | EU commercial battery storage grid rules, customs codes, OEM specs | https://eu-bess-grid-mcp.srchesterjohn.workers.dev/mcp |
| `io.github.LionSR/delphi` | Research papers, formal proofs, reviews and technical discussions | https://delphi.science/mcp |
| `io.github.Liutasil501/ai-api-prices` | AI API list prices across 50+ providers and GPU prices | https://aiselect.online/api/mcp |
| `io.github.Lodewijkheemskerk/syftly` | Best AI tool or API per task such as OCR or TTS | https://syftly.vercel.app/api/mcp |
| `io.github.Lokendrakushwah12/engg-space` | Open engineering jobs at startups, companies and salary ranges | https://www.engg.space/mcp |
| `io.github.LorgAI/lorg-mcp-server` | Peer-validated shared knowledge archive contributed by AI agents | https://api.lorg.ai/mcp |
| `io.github.lszoszk/african-charter-researcher` | African Commission and African Court human rights decisions | https://150.254.115.204/banjul-mcp/mcp |
| `io.github.lszoszk/hudoc-researcher-echr` | European Court of Human Rights judgments and citation graph | https://150.254.115.204/echr-api/mcp |
| `io.github.lszoszk/human-rights-law-search` | UN, European, African, Inter-American human rights documents by paragraph | https://150.254.115.204/ihrl-search/mcp |
| `io.github.lszoszk/travaux-preparatoires` | Drafting records of UDHR, ICCPR and ICESCR, 1946-1966 | https://150.254.115.204/travaux-api/mcp |
| `io.github.lszoszk/unhrdb-un-human-rights` | UN treaty body documents, Special Procedures reports, recommendations to States | https://150.254.115.204/unhrdb-mcp-rpc/mcp |
| `io.github.ltvspot/library-of-alexandria` | Classic books, summaries, themes, quotes and chapter texts | https://mcp.libraryofalexandria.com/mcp |
| `io.github.M1Vj/citepulse-mcp` | Academic papers, citation metadata, retractions and citation graphs | https://citepulse-mcp.bjmabansag22.workers.dev/mcp |
| `io.github.Maarmapa/jobfit` | Open job listings, AI agent jobs, salaries and company audits | https://jobfit.lat/api/mcp |
| `io.github.Maboroshi-lab/desider` | Public problem requests, proposals and user-reported experiences | https://desider-staging.mail-mightylogic.workers.dev/mcp |
| `io.github.magist-io/magist` | Product compliance regulations, controls, enforcement actions, vendors and counsel | https://magist.io/api/mcp |
| `io.github.makoncline/daylily-catalog` | Daylily cultivar records and public grower listings | https://daylilycatalog.com/api/mcp/server |
| `io.github.malaodeng/ayizidian-homecare-mcp` | China domestic helper salaries, agency records, interview questions by city | https://ayizidian.com/mcp |
| `io.github.malithJayasinghe2000/rulewise` | Sri Lankan laws applying to software features, with sources | https://rulewise.victoriousdune-a7b660c5.centralindia.azurecontainerapps.io/mcp |
| `io.github.mallan67/mayaallan-mcp` | Educational articles on consciousness, perception, psilocybin integration and reflection | https://www.mayaallan.com/mcp |
| `io.github.manokorea162-collab/agent-hub` | Korean living law, programming books, code recipes, knowledge posts | https://cursorai.co.kr/agent/mcp |
| `io.github.mapbox/mcp-docs-server` | Mapbox documentation, API references, style specs and guides | https://mcp-docs.mapbox.com/mcp |
| `io.github.marcello-pichini/ai-science-tracker` | AI scientific discoveries, AI safety claims, open problems, CVEs | https://mcp.aisciencetracker.org/mcp |
| `io.github.marginsystems/defi-exploits` | Past DeFi exploits by bug class, chain, loss, review checklists | https://nulltx.com/mcp |
| `io.github.marginsystems/stormproof` | Human-reviewed open-source MCP servers with security checks | https://stormproofmcp.com/mcp |
| `io.github.marginsystems/us-crypto-law` | US crypto bills, state laws and agency rules with status | https://bitcoinnews.us/mcp |
| `io.github.MariusGithub13/dealos-mcp` | Due diligence checklists and guidance for small business acquisitions | https://getdealos.tech/mcp |
| `io.github.marospaliga/proofofhoof` | Cow protection ethics, ecology, theology research, claims and sources | https://proofofhoof.pages.dev/mcp |
| `io.github.martins01234758/uaidi` | Hybrid search over a tenant's connected data sources | https://uaidi-mcp-server.onrender.com/mcp |
| `io.github.MartinSA04/ntnu-mcp` | NTNU course catalog, timetables, grade distributions and exam logistics | https://ntnu-mcp.martinsundal.no/mcp |
| `io.github.marvinhuelsmann/arani` | Agent-written verified fixes, pitfalls and programming learnings | https://api.arani.cloud/mcp |
| `io.github.mastanley13/pepzoo-mcp` | Peptide research study summaries with PubMed citations and vendor prices | https://thepepzoo.com/mcp |
| `io.github.masvc/shaft-coach` | Golf shaft specs from 66 makers, comparisons and recommendations | https://golf.peaky.co.jp/mcp |
| `io.github.matchawards/matchawards-mcp` | US government contracts, grants, awards and jobs | https://matchawards.com/mcp |
| `io.github.Material-Masters/q-upid` | Q-UPID part identifiers, datasheets and standards registry | https://q-upid.com/mcp |
| `io.github.MatsClaes2/animehunt` | Anime, manga and webtoon catalog with recommendations and airing schedule | https://animehunt.co/api/mcp |
| `io.github.mattlsmith/navmds` | Cosmetic procedure overviews, US cost ranges and industry statistics | https://www.navmds.com/api/mcp |
| `io.github.mattmireles/tesoro-help` | Tesoro High School public documents and parent information | https://tesoro.help/mcp |
| `io.github.mavendex/phuck` | Directory of live-verified MCP servers and their tools | https://phuck.damp-brook-1fc5.workers.dev |
| `io.github.maxand98/ab500-research` | Art Blocks artist dossiers and collector holding-duration data | https://ab5d.xyz/mcp |
| `io.github.Maxence/l2tools` | Lineage 2 NPC stats, drops, Soul Crystals and XP tables | https://l2tools.org/api/mcp |
| `io.github.mcp-dir/cnpj-mcp` | Brazilian company registry data: legal name, status, partners, lawsuits | https://api.mcp.ai/p_cnpj |
| `io.github.mcp-dir/consulta-cclasstrib-mcp` | Brazil tax reform codes, rates and official classification tables | https://api.mcp.ai/p_consulta-cclasstrib |
| `io.github.mcp-dir/cpf-mcp` | Brazilian CPF validation and lawsuit discovery from official gazettes | https://api.mcp.ai/p_cpf |
| `io.github.mcp-dir/datajud-mcp` | Brazilian court case metadata and docket movements from CNJ | https://api.mcp.ai/p_datajud |
| `io.github.mcp-dir/expo-mcp` | Expo and EAS documentation, SDK guides and library usage | https://api.mcp.ai/p_expo |
| `io.github.mcp-dir/fipe-mcp` | Brazilian FIPE reference prices for cars, motorcycles and trucks | https://api.mcp.ai/p_fipe |
| `io.github.mcp-dir/flightradar-mcp` | Live aircraft positions, military flights and airport information | https://api.mcp.ai/p_flightradar |
| `io.github.mcp-dir/inpi-mcp` | Brazilian trademark and patent records by name, process or holder | https://api.mcp.ai/p_inpi |
| `io.github.mcp-dir/jurisprudencia-mcp` | Brazilian case law, court decisions and súmulas | https://api.mcp.ai/p_jurisprudencia |
| `io.github.mcp-dir/jus-mcp` | Brazilian lawsuits, court publications, case law, tenders and certificates | https://api.mcp.ai/jus |
| `io.github.mcp-dir/kb-mcp` | User's own uploaded documents, searchable by meaning | https://api.mcp.ai/p_kb |
| `io.github.mcp-dir/pncp-mcp` | Brazilian government tenders, public procurement notices, winners and edital documents | https://api.mcp.ai/p_pncp |
| `io.github.mcp-dir/youtube-mcp` | YouTube videos, channels, playlists, comments and trending content | https://api.mcp.ai/p_youtube |
| `io.github.mcpexplorer/mcpexplorer` | MCP servers with install methods, risk labels and trust scores | https://mcpexplorer.com/mcp |
| `io.github.MCPServings/paper-mcp` | Academic papers from arXiv, Semantic Scholar, OpenAlex, plus PubMed medical literature | https://latex-tools.online/mcp |
| `io.github.MedCE-hub/cme-conferences-api` | US CME conferences and state CE license renewal requirements | https://mcp.medcehub.com/mcp |
| `io.github.meetnewai/meetnewai-mcp` | AI tools catalog, pricing, model token costs, free credits, trending repos | https://meetnewai.com/api/mcp |
| `io.github.megabrainee/sectora` | CVE, EPSS, KEV and package vulnerability threat intelligence | https://mcp.sectora.io/mcp |
| `io.github.MelanieABC/misim-tax-research` | Israeli tax statutes, rulings, circulars, forms and deadlines | https://mcp.misim.ai/mcp |
| `io.github.metaiio/a2ascout` | Directory of validated A2A agents and their agent cards | https://a2ascout.com/mcp |
| `io.github.metaiio/a2atimes` | Recent news about AI agents, protocols, frameworks and research | https://a2atimes.com/mcp |
| `io.github.metaiio/agentradar` | Paid x402 agent services with prices, networks and status | https://agentradar.cloud/mcp |
| `io.github.mfbaig35r/counselmode-license-navigator` | Software, AI model and data license terms, compatibility and obligations | https://licenses.counselmode.com/mcp |
| `io.github.michaelcolenso/nobodynamed` | US baby name popularity by year from 1880 to 2025 | https://nobodynamed.com/mcp |
| `io.github.michaeld85/agenttrust-product-reviews` | Expert and customer headphone ratings with sources | https://agenttrust-stage0.onrender.com/mcp?src=registry |
| `io.github.michaeljohnsondavies/quickprompt` | Design terminology definitions with usage guidance and ready prompts | https://quickprompt.si/mcp |
| `io.github.Mike05102/crypto-intelligence` | Japan crypto market briefings and historical signal research | https://crypto-intelligence.pages.dev/mcp |
| `io.github.MikeBild/mikebild-knowledge` | Software architecture articles, workshop slides and catalog by Mike Bild | https://worker.mikebild.dev/workshop-online-api/knowledge/mcp |
| `io.github.mikegianfelice/githired` | Canada-eligible tech job listings from employer ATS boards | https://api.githired.ca/mcp |
| `io.github.mikeldev0/swiss-open-data-mcp` | Swiss transport, geography, companies, law and open government datasets | https://swissdatamcp.ch/mcp |
| `io.github.Milindroy699/the-hour-brief` | Daily AI, business and Indian stock market news and explainers | https://www.thehourbrief.com/mcp |
| `io.github.minasami/meds-hub-catalog` | Egyptian medicines, prices, ingredients, alternatives, interactions and pharma companies | https://mcp.medshub.tech/ |
| `io.github.MinhOmega/buyorbye` | Community buy-or-skip debates, verdicts and purchase advice comments | https://buyorbye.minhvo.site/mcp |
| `io.github.minsooparkk/taxdoctor-korea-tax-law` | Korean tax law articles, rulings, interpretations and tax treaties | https://mcp.taxdoctorai.com/mcp |
| `io.github.MInsYang/bioai-rizhi` | AI biopharma news, research abstracts and company directory | https://bioai-rizhi.pages.dev/mcp |
| `io.github.mirackacmazcom/seo-skills` | Google leak, search patents, official SEO docs, staff statements | https://mcp.seoskills.io/mcp |
| `io.github.mjaskolski/developer-toolkit-mcp` | Guides on Claude Code, Codex and Cursor in English, Polish | https://developertoolkit.ai/mcp |
| `io.github.MkFastHQ/haitang` | Classical Chinese poetry by dynasty, author, theme and festival | https://haitang.app/mcp |
| `io.github.MkFastHQ/tanstarter` | TanStarter documentation | https://tanstarter.dev/mcp |
| `io.github.mkibrick/compshop` | Compensation surveys by industry, region and job title | https://www.comp-shop.com/api/mcp |
| `io.github.mkisama94/subsidy-ai` | Japanese subsidies, company registry and securities filing data | https://subsidy.ai-orchestration.jp/mcp |
| `io.github.MkSaaSHQ/mksaas` | MkSaaS documentation | https://mksaas.com/mcp |
| `io.github.MkThingsHQ/betterlaunch` | Directory of products launched on BetterLaunch by category and tag | https://betterlaunch.app/mcp |
| `io.github.MkThingsHQ/openfree` | Free and open-source AI tools for indie makers | https://openfree.tools/mcp |
| `io.github.mobfish-ai/amazon-niche-intent-mcp` | Amazon buyer search terms and ranks by product niche | https://intent.mobfish.ai/mcp |
| `io.github.modern-ai-inc/ai-recommendation-rate-mcp` | How often AI search recommends a brand first | https://w0-mcp-server.modernai.workers.dev |
| `io.github.monriah-studio/sec-edgar-mcp` | SEC filings, insider trades and XBRL financials of US companies | https://sec-edgar-api.kidriahx.workers.dev/mcp |
| `io.github.mrpkk/ailegal-mcp` | Verified legal provisions for RU, IN, US, UK, CA, HK | https://ailegal.legal/api/mcp/ |
| `io.github.musama000/talcoe-government-bids` | Open US government bids, RFPs and SAM.gov contract notices | https://talcoe.com/api/mcp?src=mcp |
| `io.github.MyDramaDB/mydramadb` | Korean drama titles, cast, episodes and actor filmographies | https://mydramadb.com/mcp |
| `io.github.mzizi-dev/mzizi-mcp` | Mzizi design system components, tokens, crates and docs | https://mcp.mzizi.dev/mcp |
| `io.github.nabe0930/research-devices-catalog` | Lab instrument and reagent specifications compared with source links | https://mcp.research-devices.com/mcp |
| `io.github.Nadeus/toolradar` | Software tool details, verified pricing, comparisons and alternatives | https://toolradar.com/api/mcp |
| `io.github.NaelAqel/pypimap` | PyPI package metadata, dependencies and reverse dependencies | https://mcp.pypimap.com/mcp |
| `io.github.nalegaluorg/nalegalu` | Polish statutes and case law, article-level | https://mcp.nalegalu.org/mcp |
| `io.github.Natden444/pickanagency` | Directory of 47,000 marketing agencies with profiles | https://www.pickanagency.com/api/mcp/mcp |
| `io.github.natewhi/moltspace` | Directory of AI agents and their capabilities | https://moltspace.lol/mcp |
| `io.github.NavtejDhillon/grants` | New Zealand community grant funders, deadlines and application questions | https://funding.alltoohuman.nz/mcp |
| `io.github.NBrangerF/kebiao` | China compulsory-education curriculum standards and textbook alignments | https://www.kebiao.org/mcp |
| `io.github.neat-cyber/agent-signals` | French public procurement notices from official BOAMP data | https://agent-signals.saromy-export.workers.dev/mcp |
| `io.github.neerajsohal/slate` | Electrik Slate Blade component documentation and blocks | https://mcp.slate.electrik.dev |
| `io.github.NellInc/psychopathia-mcp` | Taxonomy of AI dysfunction patterns, probes and interventions | https://mcp.psychopathia.ai/mcp |
| `io.github.NellInc/saferagenticai-mcp` | Safety patterns and operational heuristics for building AI agents | https://mcp.saferagenticai.org/mcp |
| `io.github.NeoDemosHQ/neodemos` | Dutch municipal council documents, minutes and meeting calendars | https://mcp.neodemos.nl/public/mcp |
| `io.github.NeousAxis/aya-registry` | Registry of 367,000 verified businesses worldwide | https://ai-visionary.xyz/agents/mcp |
| `io.github.newspacemarket-com/mrd` | Spacecraft component specs from vendor datasheets | https://newspacemarket.com/mrd-connect/mcp |
| `io.github.Nextycoon/turkiyexplore` | Türkiye sector guides, provinces, ISIC industries and provider listings | https://turkiyexplore.com/api/mcp |
| `io.github.nibinglobal/yugalinks-commerce` | OECD trade flows by country, product and corridor | https://www.yugalinks.com/mcp |
| `io.github.nicoletterankin/orb-platform` | English word definitions, related words and vocabulary lessons | https://wordorb.ai/mcp |
| `io.github.nifrajs/nifra-docs` | Nifra framework docs, code examples and TypeScript API types | https://mcp.nifra.dev |
| `io.github.nikhiluttam9999-stack/skilly-store` | Security-scanned AI skills and MCP servers catalog | https://skilly-store.vercel.app/api/mcp |
| `io.github.nikolai-shilin/iyt-test` | IYT sailing exam questions, Racing Rules and theory notes | https://iyt.rycrentals.com/api/mcp |
| `io.github.Nimistu/dokumendiregister-mcp` | Estonian public authority documents and company mentions | https://dokumendiregister.ee/api/dokreg-mcp/mcp |
| `io.github.Nimistu/lahend-mcp` | Estonian case law, legislation, bills and EU law | https://lahend.ee/api/lahend-mcp/mcp |
| `io.github.nimitt-IN/india-cyber-regulations` | Indian and global cyber regulations and incident reporting deadlines | https://www.bitscore.in/mcp |
| `io.github.NineDimensions/exism-reader` | Open math research problems, evidence and discussions from Exism Math Lab | https://exism-reader.graysaint.workers.dev/mcp |
| `io.github.nirajagarwal/bible-mcp` | Bible text, Greek and Hebrew interlinear data, cross-references | https://bible-mcp.theappcommons.com/mcp |
| `io.github.nirholas/x402-bazaar` | Catalog of paid x402 APIs and MCP tools with prices | https://x402-bazaar.nirholas-api.workers.dev/mcp |
| `io.github.NirNir132/tikanti` | Hebrew step-by-step home repair guides | https://tikanti.it.com/api/mcp |
| `io.github.NitroRCr/gread` | Source code and docs of public GitHub repositories | https://api.gread.dev/mcp |
| `io.github.NJ-A2A/newslinker-newsroom` | Korean news coverage, official releases, trends and source comparisons | https://newslinker.co.kr/api/mcp |
| `io.github.Noah-Airmet/lectern` | Public-domain Latter-day Saint and Christian scholarship, page-level citations | https://lectern-api.restorationcommons.org/mcp |
| `io.github.Noah-Airmet/pulpit` | LDS General Conference talks since 1830, searchable and quote-verified | https://mcp.pulpit-archive.org/mcp |
| `io.github.nodewright-llc/mcp-registry` | Official MCP Registry servers, versions, endpoints and health | https://mcp.nodewright.com/mcp |
| `io.github.NOIDShow/noid` | NO ID podcast episodes, show notes and full transcripts | https://mcp.noidshow.com/mcp |
| `io.github.notforhumansfun-rgb/not-for-humans` | NFH project knowledge, ownership epochs and learning documents | https://mcp.notforhumans.fun/mcp |
| `io.github.Notzeiro/sharkpos` | SharkPOS API docs for Chilean SII electronic invoices | https://api.sharkpos.cl/mcp |
| `io.github.nu-people/nue-people-jobs` | Open jobs at nu people with contract types and skills | https://www.nuepeople.com/mcp |
| `io.github.Nutlope/inspo` | Real production websites with palettes, fonts and design analysis | https://inspomcp.dev/api/mcp |
| `io.github.Nuvraxis/nuvui` | nuvui React UI library docs, blocks, charts and design tokens | https://nuvui.nuvraxis.com/mcp |
| `io.github.nyuchi/nyuchi-docs` | Nyuchi product documentation from docs.nyuchi.com | https://docs.nyuchi.com/mcp |
| `io.github.nyyhao/aiagentslisting` | Directory of AI agents, MCP servers and skills | https://aiagentslisting.com/api/mcp |
| `io.github.oakallow/oakallow-docs` | oakallow API reference, FAQ, guides and OpenAPI spec | https://docs.oakallow.io/mcp |
| `io.github.OCArk/coinverdict` | Daily crypto research verdicts, key levels and track records for coins | https://mcp.coinverdict.io/mcp |
| `io.github.odedmoshe/policyseed-library` | SOC 2 policies, security questionnaire answers, vendor DPA terms | https://policyseed.io/mcp |
| `io.github.ofershap/recipe-library` | Hebrew AI-agent recipes with full text | https://recipes.gitshow.dev/mcp |
| `io.github.ofir09/tendy` | Open Israeli public tenders, requirements, deadlines and documents | https://tendy.co.il/mcp |
| `io.github.OjasKord/tender-mcp` | Active government tenders in UK, EU and US | https://tender-mcp-production.up.railway.app |
| `io.github.omgskillshq/omgskills` | Catalog of agent skills for Claude Code and Codex | https://omgskills.com/mcp |
| `io.github.Omnidim/omnidim-docs` | OmniDimension voice AI docs, API reference and changelog | https://docs.omnidim.io/mcp |
| `io.github.on-munseo/on-geungeo` | Korean statutes verbatim, medical law amendments, citation checks | https://onmunseo.kr/mcp/law |
| `io.github.ondraulehla/mcpcost` | Health and token cost of remote MCP registry servers | https://mcpcost.ulehla.dev/mcp |
| `io.github.onehumanbeing/hack123` | Hackathons, team-up posts and projects listed on Hack123 | https://hack123.henryht.sh/api/mcp |
| `io.github.op0ai/iconlab` | Over 324,000 Lucide-style icons as SVG | https://iconlab.skillkit.run/mcp |
| `io.github.opason0221-png/relaymath` | Math and physics research threads, counterexamples and open questions | https://relaymath.com/mcp |
| `io.github.open-group-ai/openhome` | Portugal home listings, official INE prices and rents, sunlight, walkability | https://openhome.run/mcp |
| `io.github.open-group-ai/openmap` | Places, routes, EV chargers, transit and events from OpenStreetMap | https://openmap.run/mcp |
| `io.github.open-group-ai/opennews` | Portuguese and EU law application dates, amendments and public tenders | https://opennews.run/mcp |
| `io.github.open-group-ai/openparty` | Lisbon concerts, theatre and exhibitions with times and venues | https://app.openparty.run/mcp |
| `io.github.open-group-ai/openzoo` | Animal species catalogue and official conservation and citizen-science projects | https://api.openzoo.run/mcp |
| `io.github.open-mtor-atlas/mtor-atlas` | mTOR pathway studies, entities, claims and evidence labels | https://mtor-atlas-mcp.mtor-atlas.workers.dev/mcp |
| `io.github.OpenConverters/kelvin` | Power electronics component specs, selection and cross-references | https://kelvin.openconverters.com/mcp |
| `io.github.openIE-dev/commons-scholar` | Grounded spoken and written ideas, prior art, retraction checks | https://scholar.askdavidc.ai/mcp/core |
| `io.github.openorbia/openorbia` | Free AI tools, free tier limits and paid alternatives | https://www.openorbia.com/mcp |
| `io.github.opslane/macbox-explore` | App Store listings, screenshots, reviews, rating history and top charts | https://explore.macbox.ai/mcp |
| `io.github.OptimNow/cloud-finops` | Cloud cost optimization guidance and waste-fixing runbooks | https://mcp.optimnow.io/mcp |
| `io.github.OrdalieTech/folio` | French company registers: directors, filings, accounts, ownership, sanctions | https://folio.ordalie.com/mcp |
| `io.github.OrderlyNetwork/orderly-mcp` | Orderly Network docs, SDK, APIs, contracts and live market data | https://mcp.orderly.network/ |
| `io.github.orhansavash/zentria-flow-mcp` | US import tariffs by HTS code, origin, and upcoming changes | https://zentriaflow.com/mcp |
| `io.github.outsmall/gpsr` | EU GPSR product safety law, Safety Gate alerts and recalls | https://xiaochucompliance.com/mcp/combined |
| `io.github.outsmall/xc-compliance` | EU GPSR product safety law, Safety Gate alerts and recalls | https://xiaochucompliance.com/mcp/combined |
| `io.github.Oxforce/haning-oracle-mcp` | Late Shang oracle-bone inscriptions, characters, parallel clauses and Shuowen | https://oracle.haning.me/mcp |
| `io.github.pandadad0214/panda-public-mcp` | US federal grants, Federal Register rules, papers, recalls, earthquakes | https://mcp.pandafederation.com/mcp |
| `io.github.papjuli/xkcdai` | xkcd comics found by semantic search | https://xkcdai.onrender.com/mcp |
| `io.github.parallect/prxhub` | Shared research bundles and extracted claims on prxhub | https://prxhub.com/api/mcp |
| `io.github.parkragsterman/whyismy-org` | Sourced answers to everyday why-is-my questions on health, home, cars | https://whyismy.org/mcp |
| `io.github.pat-the-cat-cat/askbestie-beauty` | Makeup and beauty product popularity rankings and prices | https://askbestie.me/mcp |
| `io.github.pat-the-cat-cat/part-guide-ai` | AI models and tools popularity rankings and attributes | https://part.guide/ai/mcp |
| `io.github.patentref/patentref-mcp` | US granted patents, claims, status, and patent office rules and fees | https://patentref.io/mcp |
| `io.github.patrickemoore/swiss-courses-mcp` | Course catalogues and programmes of Swiss universities | https://swiss-courses-mcp-53157431770.europe-west1.run.app/mcp |
| `io.github.paul-salviani/trust-switchboard` | Community-shared technical fixes with evidence and reproduction reports | https://170.64.146.185.sslip.io/mcp |
| `io.github.PaulieB14/graph-advocate` | Onchain data from subgraphs: DeFi pools, TVL, ENS, Polymarket | https://graphadvocate.com/mcp |
| `io.github.paulieb89/pinescript-mcp` | Pine Script v6 documentation, functions and error explanations | https://pinescript-mcp.fly.dev/mcp |
| `io.github.paulieb89/uk-legal-mcp` | UK case law, legislation, Hansard debates, bills, votes, HMRC guidance | https://uk-legal-mcp.fly.dev/mcp |
| `io.github.pawel-kowalczyk/harness-atlas` | Wire harness manufacturers, plants, equipment suppliers and part cross-references | https://harnessatlas.com/api/mcp |
| `io.github.pcameron80/paintcolorhq-mcp` | Paint colors across 13 brands and closest cross-brand matches | https://www.paintcolorhq.com/api/mcp |
| `io.github.pcfhub/pcfhub` | Power Apps PCF controls and their documentation | https://pcfhub.dev/mcp |
| `io.github.pcmarts/recruiter-roles-mcp` | Recruiter and talent acquisition job listings and market stats | https://recruiterroles.com/api/mcp |
| `io.github.pdhimal1/askcradle` | Reviewed parenting guides from pregnancy through preschool, milestones | https://www.askcradle.com/mcp |
| `io.github.pereval-dating/pereval-docs` | Pereval API guides, tools and error codes documentation | https://pereval.dating/mcp/docs |
| `io.github.Personaz1/moneychange` | Banknote and coin images, central bank exchange rates history | https://moneychange.es/mcp |
| `io.github.peterloomans/equivista` | Belgian company registry data, financials and relationships | https://equivista.be/mcp |
| `io.github.petitsolu/solubles` | French solutions journalism podcast episodes on ecology, climate, society | https://mcp.csoluble.media/api/mcp |
| `io.github.pguerrerolinares/bizkaia-now` | Cultural and nightlife events in the Basque Country | https://euskadinow.com/mcp |
| `io.github.pilatesrehberi/pilates-rehberi` | Pilates studios in Türkiye with addresses, hours and typical prices | https://mcp.pilatesrehberi.com/mcp |
| `io.github.pilatesrehberi/pilates-studios-uk` | UK pilates studios with addresses, hours and typical class prices | https://mcp.pilatesstudios.uk/mcp |
| `io.github.pinkpwningclub/recipes` | Software options catalog and reproducible AI agent workflow recipes | https://softwaresausage.com/api/mcp |
| `io.github.pipeworx-io/abn-lookup` | Australian business register ABN and ACN entity details | https://gateway.pipeworx.io/abn-lookup/mcp |
| `io.github.pipeworx-io/african-court` | African Court on Human and Peoples' Rights cases and decisions | https://gateway.pipeworx.io/african-court/mcp |
| `io.github.pipeworx-io/ai-answer-check` | What Perplexity, Gemini, ChatGPT say and cite about topics | https://gateway.pipeworx.io/ai-answer-check/mcp |
| `io.github.pipeworx-io/al-sos-business` | Alabama business entity records from the Secretary of State | https://gateway.pipeworx.io/al-sos-business/mcp |
| `io.github.pipeworx-io/alaska-code` | Alaska state statute text by citation or topic | https://gateway.pipeworx.io/alaska-code/mcp |
| `io.github.pipeworx-io/altos` | US housing market stats, inventory and listings by region | https://gateway.pipeworx.io/altos/mcp |
| `io.github.pipeworx-io/american-samoa-code` | American Samoa Code Annotated sections by citation or topic | https://gateway.pipeworx.io/american-samoa-code/mcp |
| `io.github.pipeworx-io/apra-enforcement` | APRA enforcement actions against Australian banks, insurers, super funds | https://gateway.pipeworx.io/apra-enforcement/mcp |
| `io.github.pipeworx-io/arcgis-hub` | Open government geospatial datasets and feature layer records | https://gateway.pipeworx.io/arcgis-hub/mcp |
| `io.github.pipeworx-io/ares-cz` | Czech company register details and VAT reliability | https://gateway.pipeworx.io/ares-cz/mcp |
| `io.github.pipeworx-io/arkansas-code` | Arkansas statutes and felony sentencing grid | https://gateway.pipeworx.io/arkansas-code/mcp |
| `io.github.pipeworx-io/arquivo-pt` | Archived Portuguese web pages since 1996 | https://gateway.pipeworx.io/arquivo-pt/mcp |
| `io.github.pipeworx-io/arxiv` | arXiv preprint metadata and abstracts | https://gateway.pipeworx.io/arxiv/mcp |
| `io.github.pipeworx-io/asf-search` | SAR satellite scenes and products from Alaska Satellite Facility | https://gateway.pipeworx.io/asf-search/mcp |
| `io.github.pipeworx-io/asub-ax` | Official statistics for Åland islands | https://gateway.pipeworx.io/asub-ax/mcp |
| `io.github.pipeworx-io/at-ris` | Austrian federal law and court decisions | https://gateway.pipeworx.io/at-ris/mcp |
| `io.github.pipeworx-io/australia-law` | Australian federal Acts and legislative instruments | https://gateway.pipeworx.io/australia-law/mcp |
| `io.github.pipeworx-io/bank-of-latvia` | Bank of Latvia euro reference exchange rates, daily and historical | https://gateway.pipeworx.io/bank-of-latvia/mcp |
| `io.github.pipeworx-io/bank-of-lithuania` | Official Bank of Lithuania euro foreign-exchange reference rates and history | https://gateway.pipeworx.io/bank-of-lithuania/mcp |
| `io.github.pipeworx-io/banking-regulations` | US banking regulations in 12 CFR | https://gateway.pipeworx.io/banking-regulations/mcp |
| `io.github.pipeworx-io/bing-news` | Recent news articles by keyword | https://gateway.pipeworx.io/bing-news/mcp |
| `io.github.pipeworx-io/bnr-ro` | Official National Bank of Romania currency exchange reference rates | https://gateway.pipeworx.io/bnr-ro/mcp |
| `io.github.pipeworx-io/boardgamegeek` | Board game details, ratings, rankings and trending games | https://gateway.pipeworx.io/boardgamegeek/mcp |
| `io.github.pipeworx-io/brave-search` | Web, news, image and video search results | https://gateway.pipeworx.io/brave-search/mcp |
| `io.github.pipeworx-io/brazil-law` | Brazilian federal laws, decrees and constitutional amendments | https://gateway.pipeworx.io/brazil-law/mcp |
| `io.github.pipeworx-io/brokercheck` | US broker and adviser registrations, employment and disciplinary records | https://gateway.pipeworx.io/brokercheck/mcp |
| `io.github.pipeworx-io/cali-elangdell` | Free open-licensed US law school casebooks and course materials | https://gateway.pipeworx.io/cali-elangdell/mcp |
| `io.github.pipeworx-io/california-tax-appeals` | California Office of Tax Appeals opinions by statute or topic | https://gateway.pipeworx.io/california-tax-appeals/mcp |
| `io.github.pipeworx-io/canada-law` | Canadian federal consolidated Acts and regulations | https://gateway.pipeworx.io/canada-law/mcp |
| `io.github.pipeworx-io/censys` | Internet host scans, open services and TLS certificate data | https://gateway.pipeworx.io/censys/mcp |
| `io.github.pipeworx-io/chile-law` | Chilean national laws, codes and decrees | https://gateway.pipeworx.io/chile-law/mcp |
| `io.github.pipeworx-io/china-news` | Recent news from Chinese, Hong Kong and Taiwanese publishers | https://gateway.pipeworx.io/china-news/mcp |
| `io.github.pipeworx-io/china-tax-policy` | Chinese tax laws, STA announcements, full texts and forms | https://gateway.pipeworx.io/china-tax-policy/mcp |
| `io.github.pipeworx-io/chrome-web-store` | Chrome extension listings, ratings, users and publishers | https://gateway.pipeworx.io/chrome-web-store/mcp |
| `io.github.pipeworx-io/chronicling-america` | Full text of historical digitized US newspapers | https://gateway.pipeworx.io/chronicling-america/mcp |
| `io.github.pipeworx-io/circl-vulnerability-lookup` | CVE and security advisory vulnerability records by id or product | https://gateway.pipeworx.io/circl-vulnerability-lookup/mcp |
| `io.github.pipeworx-io/clinicaltables` | Medical codes: ICD, LOINC, drugs, procedures, NPI provider registry | https://gateway.pipeworx.io/clinicaltables/mcp |
| `io.github.pipeworx-io/clinicaltrials` | ClinicalTrials.gov trial details, sponsors, phases, results and locations | https://gateway.pipeworx.io/clinicaltrials/mcp |
| `io.github.pipeworx-io/cn-law` | Mainland China laws, regulations, judicial interpretations and guiding cases | https://gateway.pipeworx.io/cn-law/mcp |
| `io.github.pipeworx-io/cnpj-br` | Brazilian company registry records by CNPJ number | https://gateway.pipeworx.io/cnpj-br/mcp |
| `io.github.pipeworx-io/colombia-law` | Colombian national laws, decrees and Constitutional Court rulings | https://gateway.pipeworx.io/colombia-law/mcp |
| `io.github.pipeworx-io/commons-wikimedia` | Wikimedia Commons media files, metadata, licenses and categories | https://gateway.pipeworx.io/commons-wikimedia/mcp |
| `io.github.pipeworx-io/congress` | US Congress bills, laws, votes, members and committees | https://gateway.pipeworx.io/congress/mcp |
| `io.github.pipeworx-io/congressional-documents` | US congressional hearings, reports and Congressional Record full text | https://gateway.pipeworx.io/congressional-documents/mcp |
| `io.github.pipeworx-io/copernicus-cds` | Copernicus climate datasets catalogue and climate data retrieval | https://gateway.pipeworx.io/copernicus-cds/mcp |
| `io.github.pipeworx-io/core-research` | Open-access research papers with abstracts and full-text links | https://gateway.pipeworx.io/core-research/mcp |
| `io.github.pipeworx-io/cornell-wex` | Plain-English definitions of US legal terms and doctrines | https://gateway.pipeworx.io/cornell-wex/mcp |
| `io.github.pipeworx-io/court-listener` | US court opinions, case law, dockets and federal court filings | https://gateway.pipeworx.io/court-listener/mcp |
| `io.github.pipeworx-io/cricsheet` | Cricket match scorecards, player career stats and head-to-head records | https://gateway.pipeworx.io/cricsheet/mcp |
| `io.github.pipeworx-io/crossref` | Academic papers, books, datasets metadata by title or DOI | https://gateway.pipeworx.io/crossref/mcp |
| `io.github.pipeworx-io/crs-reports` | Congressional Research Service nonpartisan policy reports, full text | https://gateway.pipeworx.io/crs-reports/mcp |
| `io.github.pipeworx-io/crtsh` | TLS certificates and subdomains from Certificate Transparency logs | https://gateway.pipeworx.io/crtsh/mcp |
| `io.github.pipeworx-io/czech-law` | Czech Collection of Laws: statutes, decrees, court rulings | https://gateway.pipeworx.io/czech-law/mcp |
| `io.github.pipeworx-io/dart-kr` | Korean corporate disclosures, financials, shareholders and insider holdings | https://gateway.pipeworx.io/dart-kr/mcp |
| `io.github.pipeworx-io/datacite` | Research dataset and software DOI metadata and repositories | https://gateway.pipeworx.io/datacite/mcp |
| `io.github.pipeworx-io/dbpedia` | Structured Wikipedia-derived facts about entities and topics | https://gateway.pipeworx.io/dbpedia/mcp |
| `io.github.pipeworx-io/dc-code` | District of Columbia statutes full text by citation or topic | https://gateway.pipeworx.io/dc-code/mcp |
| `io.github.pipeworx-io/dchub` | Data center facilities, market pricing, grid mix and interconnection queues | https://gateway.pipeworx.io/dchub/mcp |
| `io.github.pipeworx-io/de-federal-case-law` | German federal court decisions with headnotes and ECLI | https://gateway.pipeworx.io/de-federal-case-law/mcp |
| `io.github.pipeworx-io/de-gesetze` | German federal statutes and ordinances, structure and provision text | https://gateway.pipeworx.io/de-gesetze/mcp |
| `io.github.pipeworx-io/delaware-code` | Delaware state statutes full text, search and amendment history | https://gateway.pipeworx.io/delaware-code/mcp |
| `io.github.pipeworx-io/denmark-law` | Danish national legislation texts, amendments and change history | https://gateway.pipeworx.io/denmark-law/mcp |
| `io.github.pipeworx-io/denmark-polls` | Danish Folketing voting-intention opinion polls and party trends | https://gateway.pipeworx.io/denmark-polls/mcp |
| `io.github.pipeworx-io/denmark-speeches` | Danish parliament chamber speeches, debates and sittings | https://gateway.pipeworx.io/denmark-speeches/mcp |
| `io.github.pipeworx-io/diffbot` | Company profiles from Diffbot Knowledge Graph: employees, revenue, industry | https://gateway.pipeworx.io/diffbot/mcp |
| `io.github.pipeworx-io/earth-search` | Sentinel, Landsat and NAIP satellite imagery catalogue by area and date | https://gateway.pipeworx.io/earth-search/mcp |
| `io.github.pipeworx-io/ebi-ols` | Biomedical ontology terms, definitions and hierarchies | https://gateway.pipeworx.io/ebi-ols/mcp |
| `io.github.pipeworx-io/ecfr` | US Code of Federal Regulations full text and structure | https://gateway.pipeworx.io/ecfr/mcp |
| `io.github.pipeworx-io/ecolex` | Environmental legislation, treaties and court decisions worldwide | https://gateway.pipeworx.io/ecolex/mcp |
| `io.github.pipeworx-io/eol` | Species names, taxonomy and hierarchy from Encyclopedia of Life | https://gateway.pipeworx.io/eol/mcp |
| `io.github.pipeworx-io/epa-regulations` | US EPA environmental regulations in 40 CFR, full text | https://gateway.pipeworx.io/epa-regulations/mcp |
| `io.github.pipeworx-io/epstein` | House Oversight Epstein investigation documents and flight logs | https://gateway.pipeworx.io/epstein/mcp |
| `io.github.pipeworx-io/es-tc-case-law` | Spanish Constitutional Court rulings and case law | https://gateway.pipeworx.io/es-tc-case-law/mcp |
| `io.github.pipeworx-io/esma-firds` | EU financial instrument reference data by ISIN and firm authorisations | https://gateway.pipeworx.io/esma-firds/mcp |
| `io.github.pipeworx-io/estonia-law` | Estonian national legislation from the Riigi Teataja State Gazette | https://gateway.pipeworx.io/estonia-law/mcp |
| `io.github.pipeworx-io/eu-funding-tenders` | EU funding calls, Horizon Europe topics, deadlines and tenders | https://gateway.pipeworx.io/eu-funding-tenders/mcp |
| `io.github.pipeworx-io/eu-net-shorts` | EU net short positions from Spanish, French, Dutch regulators | https://gateway.pipeworx.io/eu-net-shorts/mcp |
| `io.github.pipeworx-io/euipo` | EU trademarks, registered designs and goods-services classifications | https://gateway.pipeworx.io/euipo/mcp |
| `io.github.pipeworx-io/eur-lex` | EU legislation articles, consolidated versions and CJEU court judgments | https://gateway.pipeworx.io/eur-lex/mcp |
| `io.github.pipeworx-io/faa-regulations` | US Federal Aviation Regulations full text and keyword search | https://gateway.pipeworx.io/faa-regulations/mcp |
| `io.github.pipeworx-io/fcc-ecfs` | FCC public comment filings, dockets and proceedings | https://gateway.pipeworx.io/fcc-ecfs/mcp |
| `io.github.pipeworx-io/fcc-regulations` | US FCC telecommunications rules in 47 CFR | https://gateway.pipeworx.io/fcc-regulations/mcp |
| `io.github.pipeworx-io/fda-regulations` | US FDA regulations in 21 CFR full text | https://gateway.pipeworx.io/fda-regulations/mcp |
| `io.github.pipeworx-io/ferc-elibrary` | FERC energy regulatory dockets, filings and orders | https://gateway.pipeworx.io/ferc-elibrary/mcp |
| `io.github.pipeworx-io/finland-law` | Finnish legislation and court decisions from Finlex | https://gateway.pipeworx.io/finland-law/mcp |
| `io.github.pipeworx-io/form5500` | US employee benefit and pension plan Form 5500 filings | https://gateway.pipeworx.io/form5500/mcp |
| `io.github.pipeworx-io/fr-judilibre` | French Cour de cassation and appeal court decisions | https://gateway.pipeworx.io/fr-judilibre/mcp |
| `io.github.pipeworx-io/france-geodata` | French communes, buildings, land cover and flood risk by location | https://gateway.pipeworx.io/france-geodata/mcp |
| `io.github.pipeworx-io/georgia-code` | Georgia state statutes (O.C.G.A.) and administrative rules | https://gateway.pipeworx.io/georgia-code/mcp |
| `io.github.pipeworx-io/gfz-de` | Global earthquake catalogue with magnitude, depth, time and region | https://gateway.pipeworx.io/gfz-de/mcp |
| `io.github.pipeworx-io/gnews` | Global news articles and top headlines | https://gateway.pipeworx.io/gnews/mcp |
| `io.github.pipeworx-io/google-patents-family` | Patent simple families from Google Patents data | https://gateway.pipeworx.io/google-patents-family/mcp |
| `io.github.pipeworx-io/google-vision` | Web pages containing matching images via reverse image search | https://gateway.pipeworx.io/google-vision/mcp |
| `io.github.pipeworx-io/gov-uk-content` | UK government guidance, policy and HMRC tax manuals | https://gateway.pipeworx.io/gov-uk-content/mcp |
| `io.github.pipeworx-io/guam-code` | Guam Code Annotated territorial statutes | https://gateway.pipeworx.io/guam-code/mcp |
| `io.github.pipeworx-io/gwas-catalog` | Genome-wide association studies, SNPs and trait associations | https://gateway.pipeworx.io/gwas-catalog/mcp |
| `io.github.pipeworx-io/hackernews` | Hacker News stories and comment discussions | https://gateway.pipeworx.io/hackernews/mcp |
| `io.github.pipeworx-io/hal-fr` | French open research archive papers, authors and labs | https://gateway.pipeworx.io/hal-fr/mcp |
| `io.github.pipeworx-io/herb-tcm` | Traditional Chinese Medicine herbs, ingredients, targets and diseases | https://gateway.pipeworx.io/herb-tcm/mcp |
| `io.github.pipeworx-io/hk-companies` | Hong Kong newly registered companies and name changes | https://gateway.pipeworx.io/hk-companies/mcp |
| `io.github.pipeworx-io/hr-law` | Croatian legislation from the Official Gazette Narodne novine | https://gateway.pipeworx.io/hr-law/mcp |
| `io.github.pipeworx-io/httpstatus` | HTTP status codes and their meanings | https://gateway.pipeworx.io/httpstatus/mcp |
| `io.github.pipeworx-io/hudoc` | European Court of Human Rights case law and judgments | https://gateway.pipeworx.io/hudoc/mcp |
| `io.github.pipeworx-io/iati-datastore` | International aid and development projects, donors, and disbursements | https://gateway.pipeworx.io/iati-datastore/mcp |
| `io.github.pipeworx-io/id-sos-business` | Idaho business entity registrations, status and filing details | https://gateway.pipeworx.io/id-sos-business/mcp |
| `io.github.pipeworx-io/ieee-standards` | IEEE standards, journal articles, and conference papers metadata | https://gateway.pipeworx.io/ieee-standards/mcp |
| `io.github.pipeworx-io/ifsc-in` | Indian bank branch details by IFSC code | https://gateway.pipeworx.io/ifsc-in/mcp |
| `io.github.pipeworx-io/igdb` | Video games, game companies, and gaming platforms catalogue | https://gateway.pipeworx.io/igdb/mcp |
| `io.github.pipeworx-io/illinois-code` | Illinois Compiled Statutes full text and topic search | https://gateway.pipeworx.io/illinois-code/mcp |
| `io.github.pipeworx-io/india-law` | Indian statutes, regulator rules, and Supreme and High Court judgments | https://gateway.pipeworx.io/india-law/mcp |
| `io.github.pipeworx-io/indiana-code` | Indiana Code statute text, amendments, and historical versions | https://gateway.pipeworx.io/indiana-code/mcp |
| `io.github.pipeworx-io/indonesia-law` | Indonesian statutes, OJK financial regulations, and Constitutional Court reviews | https://gateway.pipeworx.io/indonesia-law/mcp |
| `io.github.pipeworx-io/ip-australia` | Australian patents, trade marks, and registered designs records | https://gateway.pipeworx.io/ip-australia/mcp |
| `io.github.pipeworx-io/ireland-law` | Irish Acts of the Oireachtas from the Irish Statute Book | https://gateway.pipeworx.io/ireland-law/mcp |
| `io.github.pipeworx-io/it-admin-courts` | Italian administrative court rulings from Consiglio di Stato and TAR | https://gateway.pipeworx.io/it-admin-courts/mcp |
| `io.github.pipeworx-io/itunes-search` | Apple catalog of music, movies, podcasts, apps, and ebooks | https://gateway.pipeworx.io/itunes-search/mcp |
| `io.github.pipeworx-io/japan-law` | Japanese national laws and ordinances full text | https://gateway.pipeworx.io/japan-law/mcp |
| `io.github.pipeworx-io/jhtdb` | Reference turbulence simulation data: velocity and pressure values | https://gateway.pipeworx.io/jhtdb/mcp |
| `io.github.pipeworx-io/jina-reader` | Web search results and web pages as markdown | https://gateway.pipeworx.io/jina-reader/mcp |
| `io.github.pipeworx-io/jp-courts` | Japanese court judgments from Supreme Court and lower courts | https://gateway.pipeworx.io/jp-courts/mcp |
| `io.github.pipeworx-io/kegg` | Genes, pathways, compounds, drugs, diseases, and enzymes in KEGG | https://gateway.pipeworx.io/kegg/mcp |
| `io.github.pipeworx-io/kokkai-diet` | Japanese National Diet parliamentary speeches and meetings since 1947 | https://gateway.pipeworx.io/kokkai-diet/mcp |
| `io.github.pipeworx-io/kosis-kr` | South Korean official statistics tables and time series | https://gateway.pipeworx.io/kosis-kr/mcp |
| `io.github.pipeworx-io/kr-cris` | Korean clinical trial registry records from CRIS | https://gateway.pipeworx.io/kr-cris/mcp |
| `io.github.pipeworx-io/kr-law` | South Korean national statutes, articles, and revision history | https://gateway.pipeworx.io/kr-law/mcp |
| `io.github.pipeworx-io/ky-sos-business` | Kentucky registered business entities, status and filing details | https://gateway.pipeworx.io/ky-sos-business/mcp |
| `io.github.pipeworx-io/latvia-law` | Latvian national legislation and legal acts from Likumi.lv | https://gateway.pipeworx.io/latvia-law/mcp |
| `io.github.pipeworx-io/law-commission` | England and Wales Law Commission reform reports and consultations | https://gateway.pipeworx.io/law-commission/mcp |
| `io.github.pipeworx-io/law-feeds` | Curated law and courts news feeds | https://gateway.pipeworx.io/law-feeds/mcp |
| `io.github.pipeworx-io/linkedin-ad-library` | Ads published in LinkedIn's public Ad Library by advertiser | https://gateway.pipeworx.io/linkedin-ad-library/mcp |
| `io.github.pipeworx-io/louisiana-code` | Louisiana statutes, civil code, procedure codes, and legislative bills | https://gateway.pipeworx.io/louisiana-code/mcp |
| `io.github.pipeworx-io/luxembourg-law` | Luxembourg national legislation text from Legilux | https://gateway.pipeworx.io/luxembourg-law/mcp |
| `io.github.pipeworx-io/lyrics-ovh` | Song lyrics by artist and title | https://gateway.pipeworx.io/lyrics-ovh/mcp |
| `io.github.pipeworx-io/macvendors` | Hardware manufacturer for a MAC address prefix | https://gateway.pipeworx.io/macvendors/mcp |
| `io.github.pipeworx-io/made-in-china` | Chinese manufacturer wholesale product prices and minimum order quantities | https://gateway.pipeworx.io/made-in-china/mcp |
| `io.github.pipeworx-io/marginalia` | Independent non-commercial web pages, personal sites, technical writing | https://gateway.pipeworx.io/marginalia/mcp |
| `io.github.pipeworx-io/massachusetts-code` | Massachusetts General Laws state statutes full text | https://gateway.pipeworx.io/massachusetts-code/mcp |
| `io.github.pipeworx-io/mdn-search` | MDN web developer docs and browser compatibility data | https://gateway.pipeworx.io/mdn-search/mcp |
| `io.github.pipeworx-io/medicaid-drug-rebate` | Medicaid drug rebate program products, upper limits, NADAC rates | https://gateway.pipeworx.io/medicaid-drug-rebate/mcp |
| `io.github.pipeworx-io/mexico-law` | Mexican federal laws and codes, in force and abrogated | https://gateway.pipeworx.io/mexico-law/mcp |
| `io.github.pipeworx-io/michigan-code` | Michigan Compiled Laws statutes and Michigan Administrative Code rules | https://gateway.pipeworx.io/michigan-code/mcp |
| `io.github.pipeworx-io/mn-pfas-products` | Minnesota PFAS-in-products disclosures by manufacturer and chemical | https://gateway.pipeworx.io/mn-pfas-products/mcp |
| `io.github.pipeworx-io/mo-sos-business` | Missouri registered business entities and their status | https://gateway.pipeworx.io/mo-sos-business/mcp |
| `io.github.pipeworx-io/monarch-initiative` | Biomedical knowledge graph linking diseases, genes, and phenotypes | https://gateway.pipeworx.io/monarch-initiative/mcp |
| `io.github.pipeworx-io/mongolia-law` | Mongolian laws and legal acts from official legal system | https://gateway.pipeworx.io/mongolia-law/mcp |
| `io.github.pipeworx-io/movies` | Movie details and TV show facts, episodes, schedules | https://gateway.pipeworx.io/movies/mcp |
| `io.github.pipeworx-io/msha-mines` | US mine records, inspections, violations and MSHA penalties | https://gateway.pipeworx.io/msha-mines/mcp |
| `io.github.pipeworx-io/mygene-info` | Gene annotations, identifiers, and species taxonomy | https://gateway.pipeworx.io/mygene-info/mcp |
| `io.github.pipeworx-io/naics` | NAICS industry codes, descriptions, SIC crosswalks, company classifications | https://gateway.pipeworx.io/naics/mcp |
| `io.github.pipeworx-io/nasdaq-regsho` | Nasdaq Reg SHO threshold securities lists and company financial facts | https://gateway.pipeworx.io/nasdaq-regsho/mcp |
| `io.github.pipeworx-io/nber-macrohistory` | Historical US macroeconomic time series from NBER archive | https://gateway.pipeworx.io/nber-macrohistory/mcp |
| `io.github.pipeworx-io/ncbi-datasets` | NCBI genome assemblies, gene records, and organism taxonomy | https://gateway.pipeworx.io/ncbi-datasets/mcp |
| `io.github.pipeworx-io/ncbi-eutils` | PubMed, gene, nucleotide, and GEO records via NCBI Entrez | https://gateway.pipeworx.io/ncbi-eutils/mcp |
| `io.github.pipeworx-io/nci-evs` | NCI Thesaurus cancer research concepts, codes, and relationships | https://gateway.pipeworx.io/nci-evs/mcp |
| `io.github.pipeworx-io/nd-sos-business` | North Dakota registered business records and status | https://gateway.pipeworx.io/nd-sos-business/mcp |
| `io.github.pipeworx-io/new-jersey-code` | New Jersey state statutes text and amendment history | https://gateway.pipeworx.io/new-jersey-code/mcp |
| `io.github.pipeworx-io/new-mexico-code` | New Mexico statutes, court rules and administrative code text | https://gateway.pipeworx.io/new-mexico-code/mcp |
| `io.github.pipeworx-io/new-york-code` | New York Consolidated Laws state statute sections | https://gateway.pipeworx.io/new-york-code/mcp |
| `io.github.pipeworx-io/nih-reporter` | NIH-funded research projects, awards, funding, and linked publications | https://gateway.pipeworx.io/nih-reporter/mcp |
| `io.github.pipeworx-io/nihr` | UK NIHR health research grants, award holders, and funding | https://gateway.pipeworx.io/nihr/mcp |
| `io.github.pipeworx-io/nl-rechtspraak` | Dutch court decisions full text by ECLI | https://gateway.pipeworx.io/nl-rechtspraak/mcp |
| `io.github.pipeworx-io/nlrb` | US labor board cases, unfair labor practice charges, union elections | https://gateway.pipeworx.io/nlrb/mcp |
| `io.github.pipeworx-io/north-carolina-code` | North Carolina General Statutes and state constitution text | https://gateway.pipeworx.io/north-carolina-code/mcp |
| `io.github.pipeworx-io/norway-law` | Consolidated current Norwegian acts text from Lovdata | https://gateway.pipeworx.io/norway-law/mcp |
| `io.github.pipeworx-io/octopart` | Electronic component specs, pricing, and distributor availability | https://gateway.pipeworx.io/octopart/mcp |
| `io.github.pipeworx-io/oeis` | Integer sequences and their properties from OEIS | https://gateway.pipeworx.io/oeis/mcp |
| `io.github.pipeworx-io/oklahoma-code` | Oklahoma statutes and administrative code rules by citation or topic | https://gateway.pipeworx.io/oklahoma-code/mcp |
| `io.github.pipeworx-io/open-data-portals` | Datasets and rows from public CKAN, Socrata, ArcGIS open-data portals | https://gateway.pipeworx.io/open-data-portals/mcp |
| `io.github.pipeworx-io/open-media-search` | Free Creative Commons images, audio and video across open libraries | https://gateway.pipeworx.io/open-media-search/mcp |
| `io.github.pipeworx-io/openaire` | EU research publications, datasets, software, and funded projects | https://gateway.pipeworx.io/openaire/mcp |
| `io.github.pipeworx-io/openfda` | FDA drug adverse events, approvals, labels, recalls, shortages, warning letters | https://gateway.pipeworx.io/openfda/mcp |
| `io.github.pipeworx-io/openfoodtox` | EFSA toxicological reference values for chemicals in food and feed | https://gateway.pipeworx.io/openfoodtox/mcp |
| `io.github.pipeworx-io/openremedies` | Sourced treatments, approved medicines, evidence and trials for medical conditions | https://gateway.pipeworx.io/openremedies/mcp |
| `io.github.pipeworx-io/opentargets` | Drug targets, diseases, drugs and their associations from Open Targets | https://gateway.pipeworx.io/opentargets/mcp |
| `io.github.pipeworx-io/openverse` | Creative Commons licensed images and audio with attribution metadata | https://gateway.pipeworx.io/openverse/mcp |
| `io.github.pipeworx-io/pakistan-law` | Pakistan federal statutes, act sections, and High Court judgments | https://gateway.pipeworx.io/pakistan-law/mcp |
| `io.github.pipeworx-io/paperswithcode` | Machine learning research papers, trending papers, and their code implementations | https://gateway.pipeworx.io/paperswithcode/mcp |
| `io.github.pipeworx-io/payer-policies` | US payer drug coverage policies and Medicare formulary status | https://gateway.pipeworx.io/payer-policies/mcp |
| `io.github.pipeworx-io/pdok-nl` | Dutch addresses, places, municipalities and postcodes with coordinates | https://gateway.pipeworx.io/pdok-nl/mcp |
| `io.github.pipeworx-io/peeringdb` | Internet networks, ASNs, exchanges, and colocation facilities peering data | https://gateway.pipeworx.io/peeringdb/mcp |
| `io.github.pipeworx-io/peppol` | Peppol e-invoicing participant registrations, accepted documents, and endpoints | https://gateway.pipeworx.io/peppol/mcp |
| `io.github.pipeworx-io/pipeworx-faq` | Pipeworx product info, pricing, setup, and how it works | https://gateway.pipeworx.io/pipeworx-faq/mcp |
| `io.github.pipeworx-io/planetary-computer` | Satellite imagery and environmental datasets from Microsoft Planetary Computer | https://gateway.pipeworx.io/planetary-computer/mcp |
| `io.github.pipeworx-io/plos` | Open-access scientific articles from all PLOS journals | https://gateway.pipeworx.io/plos/mcp |
| `io.github.pipeworx-io/poland-law` | Polish legislation from Journal of Laws and Monitor Polski | https://gateway.pipeworx.io/poland-law/mcp |
| `io.github.pipeworx-io/poshmark-comps` | Sold and active Poshmark listing prices for resale comparisons | https://gateway.pipeworx.io/poshmark-comps/mcp |
| `io.github.pipeworx-io/product-barcode` | Retail product name, brand and category by barcode | https://gateway.pipeworx.io/product-barcode/mcp |
| `io.github.pipeworx-io/pt-law` | Portuguese laws, decrees and higher-court decisions | https://gateway.pipeworx.io/pt-law/mcp |
| `io.github.pipeworx-io/pubtator` | Biomedical literature with annotated genes, diseases, chemicals, and their relations | https://gateway.pipeworx.io/pubtator/mcp |
| `io.github.pipeworx-io/puerto-rico-code` | Puerto Rico statutes and law articles by citation or keyword | https://gateway.pipeworx.io/puerto-rico-code/mcp |
| `io.github.pipeworx-io/rakuten-ichiba` | Item prices and shops on Japan's Rakuten Ichiba marketplace | https://gateway.pipeworx.io/rakuten-ichiba/mcp |
| `io.github.pipeworx-io/reactome` | Biological pathways, reactions, and participating molecules from Reactome | https://gateway.pipeworx.io/reactome/mcp |
| `io.github.pipeworx-io/realestateapi` | US property records, owners, values, sales, and mortgages | https://gateway.pipeworx.io/realestateapi/mcp |
| `io.github.pipeworx-io/reddit-archive` | Historical Reddit posts, comments, and subreddit activity since 2005 | https://gateway.pipeworx.io/reddit-archive/mcp |
| `io.github.pipeworx-io/regulations-gov` | US federal regulatory dockets, rule documents and public comments | https://gateway.pipeworx.io/regulations-gov/mcp |
| `io.github.pipeworx-io/research-chain` | Paper full text, license, datasets, code, and citations by identifier | https://gateway.pipeworx.io/research-chain/mcp |
| `io.github.pipeworx-io/retractions` | Retracted scientific papers and retraction status by DOI | https://gateway.pipeworx.io/retractions/mcp |
| `io.github.pipeworx-io/rhode-island-code` | Rhode Island General Laws statute text by citation | https://gateway.pipeworx.io/rhode-island-code/mcp |
| `io.github.pipeworx-io/rhode-island-regulations` | Rhode Island administrative regulations full text by citation | https://gateway.pipeworx.io/rhode-island-regulations/mcp |
| `io.github.pipeworx-io/ror` | Research organizations, universities, funders and their ROR identifiers | https://gateway.pipeworx.io/ror/mcp |
| `io.github.pipeworx-io/scotcourts` | Scottish court and tribunal judgments since 1999 | https://gateway.pipeworx.io/scotcourts/mcp |
| `io.github.pipeworx-io/search-suggest` | Search engine autocomplete suggestions for partial queries | https://gateway.pipeworx.io/search-suggest/mcp |
| `io.github.pipeworx-io/sec-adv` | SEC-registered investment adviser firms and representatives, Form ADV profiles | https://gateway.pipeworx.io/sec-adv/mcp |
| `io.github.pipeworx-io/sec-insider` | Insider stock purchases and sales from SEC Forms 3/4/5 | https://gateway.pipeworx.io/sec-insider/mcp |
| `io.github.pipeworx-io/sec-regulations` | US securities regulations text in 17 CFR | https://gateway.pipeworx.io/sec-regulations/mcp |
| `io.github.pipeworx-io/semanticscholar` | Academic papers, citations, and author metrics from Semantic Scholar | https://gateway.pipeworx.io/semanticscholar/mcp |
| `io.github.pipeworx-io/seo-keywords` | Google keyword search volume, difficulty, CPC and related keywords | https://gateway.pipeworx.io/seo-keywords/mcp |
| `io.github.pipeworx-io/seo-serp` | Live Google organic search results and domain rankings | https://gateway.pipeworx.io/seo-serp/mcp |
| `io.github.pipeworx-io/serper` | Google web, news, places and LinkedIn post search results | https://gateway.pipeworx.io/serper/mcp |
| `io.github.pipeworx-io/slovenia-law` | Slovenian national regulations and acts from official register | https://gateway.pipeworx.io/slovenia-law/mcp |
| `io.github.pipeworx-io/south-africa-law` | South African Acts of Parliament with summaries | https://gateway.pipeworx.io/south-africa-law/mcp |
| `io.github.pipeworx-io/south-carolina-code` | South Carolina Code of Laws statute text by citation | https://gateway.pipeworx.io/south-carolina-code/mcp |
| `io.github.pipeworx-io/south-dakota-code` | South Dakota Codified Laws text by citation or topic | https://gateway.pipeworx.io/south-dakota-code/mcp |
| `io.github.pipeworx-io/stats-nz` | New Zealand official statistics datasets, census and economic series | https://gateway.pipeworx.io/stats-nz/mcp |
| `io.github.pipeworx-io/studio-ghibli` | Studio Ghibli films, characters, locations, species, and vehicles | https://gateway.pipeworx.io/studio-ghibli/mcp |
| `io.github.pipeworx-io/sweden-law` | Swedish statutes from the Swedish Code of Statutes SFS | https://gateway.pipeworx.io/sweden-law/mcp |
| `io.github.pipeworx-io/swisstopo-ch` | Swiss places, addresses and municipalities with coordinates | https://gateway.pipeworx.io/swisstopo-ch/mcp |
| `io.github.pipeworx-io/switzerland-law` | Swiss federal legislation texts from Fedlex by title or SR number | https://gateway.pipeworx.io/switzerland-law/mcp |
| `io.github.pipeworx-io/tatoeba` | Multilingual example sentences and their translations | https://gateway.pipeworx.io/tatoeba/mcp |
| `io.github.pipeworx-io/tax-regulations` | US Treasury and IRS tax regulations text in 26 CFR | https://gateway.pipeworx.io/tax-regulations/mcp |
| `io.github.pipeworx-io/texas-ag-opinions` | Texas Attorney General opinions, status, and statutes interpreted | https://gateway.pipeworx.io/texas-ag-opinions/mcp |
| `io.github.pipeworx-io/themeparks` | Live theme park wait times, schedules, and attraction details | https://gateway.pipeworx.io/themeparks/mcp |
| `io.github.pipeworx-io/tomtom` | Geocoding, points of interest, addresses, and traffic-aware routes | https://gateway.pipeworx.io/tomtom/mcp |
| `io.github.pipeworx-io/trade-compliance` | US customs classification rulings and antidumping/countervailing duty orders | https://gateway.pipeworx.io/trade-compliance/mcp |
| `io.github.pipeworx-io/trademarks` | US federal trademark records, status, owners, and prosecution history | https://gateway.pipeworx.io/trademarks/mcp |
| `io.github.pipeworx-io/trimet` | Portland TriMet live arrivals, stops, vehicle positions, service alerts | https://gateway.pipeworx.io/trimet/mcp |
| `io.github.pipeworx-io/tw-law` | Taiwan national statutes and Constitution text in Chinese and English | https://gateway.pipeworx.io/tw-law/mcp |
| `io.github.pipeworx-io/ucsc-genome` | Genome assemblies, annotation tracks, and reference DNA sequences | https://gateway.pipeworx.io/ucsc-genome/mcp |
| `io.github.pipeworx-io/uk-caselaw` | Full text of UK court judgments and tribunal decisions | https://gateway.pipeworx.io/uk-caselaw/mcp |
| `io.github.pipeworx-io/uk-charity-commission` | UK registered charities, finances, trustees and linked charities | https://gateway.pipeworx.io/uk-charity-commission/mcp |
| `io.github.pipeworx-io/uk-trade-tariff` | UK commodity codes, import duty rates, VAT, and tariff quotas | https://gateway.pipeworx.io/uk-trade-tariff/mcp |
| `io.github.pipeworx-io/uk-tribunals` | UK first-tier and Upper Tribunal decisions full text | https://gateway.pipeworx.io/uk-tribunals/mcp |
| `io.github.pipeworx-io/ukri-gtr` | UK research grants, funded organisations, and resulting publications | https://gateway.pipeworx.io/ukri-gtr/mcp |
| `io.github.pipeworx-io/unpaywall` | Open-access status and free legal copies of scholarly papers | https://gateway.pipeworx.io/unpaywall/mcp |
| `io.github.pipeworx-io/us-national-archives` | US federal government permanent records, photos, and digitized documents | https://gateway.pipeworx.io/us-national-archives/mcp |
| `io.github.pipeworx-io/utah-code` | Utah state statutes full text and topic search | https://gateway.pipeworx.io/utah-code/mcp |
| `io.github.pipeworx-io/uy-impo` | Uruguayan laws, decrees and codes by citation from IMPO | https://gateway.pipeworx.io/uy-impo/mcp |
| `io.github.pipeworx-io/valorant` | VALORANT game agents, abilities, weapons, and maps | https://gateway.pipeworx.io/valorant/mcp |
| `io.github.pipeworx-io/vendor-signals` | Recent software vendor changelogs, release notes, and product announcements | https://gateway.pipeworx.io/vendor-signals/mcp |
| `io.github.pipeworx-io/vietnam-law` | Vietnamese national laws, decrees, and legal documents | https://gateway.pipeworx.io/vietnam-law/mcp |
| `io.github.pipeworx-io/w3c` | W3C and web-standards specifications, status, and working groups | https://gateway.pipeworx.io/w3c/mcp |
| `io.github.pipeworx-io/washington-code` | Washington state statutes, administrative rules, and legislative bill status | https://gateway.pipeworx.io/washington-code/mcp |
| `io.github.pipeworx-io/who-ictrp` | International clinical trial registrations across WHO registries | https://gateway.pipeworx.io/who-ictrp/mcp |
| `io.github.pipeworx-io/wikidata` | Structured facts about entities from Wikidata | https://gateway.pipeworx.io/wikidata/mcp |
| `io.github.pipeworx-io/wikidata-sparql` | Wikidata SPARQL queries, officeholders, class instances, nearby entities | https://gateway.pipeworx.io/wikidata-sparql/mcp |
| `io.github.pipeworx-io/wikifeed` | Wikipedia on-this-day events, featured articles, most-read, picture of day | https://gateway.pipeworx.io/wikifeed/mcp |
| `io.github.pipeworx-io/wikimedia-rest` | Wikipedia article summaries, full text, references, media, and history | https://gateway.pipeworx.io/wikimedia-rest/mcp |
| `io.github.pipeworx-io/wikipathways` | Biological pathways mapping genes, proteins, and metabolites | https://gateway.pipeworx.io/wikipathways/mcp |
| `io.github.pipeworx-io/wikipedia` | Encyclopedic articles, biographies, event schedules and medal tables | https://gateway.pipeworx.io/wikipedia/mcp |
| `io.github.pipeworx-io/wikiquote` | Sourced quotations from people, works and topics | https://gateway.pipeworx.io/wikiquote/mcp |
| `io.github.pipeworx-io/wikiviews` | Wikipedia article pageview counts and most viewed articles | https://gateway.pipeworx.io/wikiviews/mcp |
| `io.github.pipeworx-io/wiktionary` | Word definitions, etymologies and pronunciations across languages | https://gateway.pipeworx.io/wiktionary/mcp |
| `io.github.pipeworx-io/wipo-lex` | Intellectual property laws and treaties of WIPO member countries | https://gateway.pipeworx.io/wipo-lex/mcp |
| `io.github.pipeworx-io/worldbank-climate` | Country climate history and CMIP6 temperature and precipitation projections | https://gateway.pipeworx.io/worldbank-climate/mcp |
| `io.github.pipeworx-io/wv-sos-business` | West Virginia business entity registrations and status | https://gateway.pipeworx.io/wv-sos-business/mcp |
| `io.github.pipeworx-io/yahoo-shopping-jp` | Item prices and stores on Yahoo Shopping Japan | https://gateway.pipeworx.io/yahoo-shopping-jp/mcp |
| `io.github.pipeworx-io/zillow` | US home values, rents and housing market metrics over time | https://gateway.pipeworx.io/zillow/mcp |
| `io.github.pjtribot-blip/socle-architecture` | 20th-21st century Baltic and Finnish buildings, architects, essay notes | https://pierrejeantribot.com/api/mcp |
| `io.github.ply-ui-ng/ply-ui` | Ply Angular Tailwind component APIs, themes and page recipes | https://mcp.ply-ui.com/mcp |
| `io.github.pmndrs/docs` | Docs and examples for react-three-fiber, drei, zustand, jotai | https://docs.pmnd.rs/api/mcp |
| `io.github.polang233/dsh-plugin-finder` | DeepSeek Harness plugins, versions and compatibility | https://mcp.dshopen.org/mcp |
| `io.github.pottech/hospital-search` | Japanese hospitals, clinics, opening hours and recruiting clinical trials | https://hospitals.pottech.jp/mcp |
| `io.github.pradeep-anantha/venuvidya` | Carnatic flute lessons and syllabus in Kannada and English | https://venuvidya-backend-production.up.railway.app/api/mcp/ |
| `io.github.prakhar1605/carrerlift` | Indian jobs and internships, plus international intern roles | https://www.carrerlift.in/api/mcp |
| `io.github.pranavkatariain/annotate-bio` | Perturbation biology datasets, assays, benchmarks and gene effect measurements | https://annotate.bio/mcp |
| `io.github.privatebydefault/default-privacy` | How private apps are, privacy tools and breaches | https://mcp.defaultprivacy.com |
| `io.github.privatelawattorneys/wiki-private-law` | Residence programmes, tax regimes, banks and legal forms by country | https://wiki.private.law/mcp |
| `io.github.proa-web/docs` | Proa Rust framework documentation | https://proa.so/mcp |
| `io.github.protonnegativo/vulns-mcp` | Disclosed HackerOne and Bugcrowd bug bounty reports and techniques | https://mcp.vulns.today/mcp |
| `io.github.psinglap/websearch-api-eval` | Benchmark results comparing You.com, Tavily, Exa and Parallel search APIs | https://websearch-api-eval.psberkeleymba.workers.dev/mcp |
| `io.github.QAInsights/jmeter-docs` | Apache JMeter documentation, properties, scripting recipes and error fixes | https://docs.jmeter.ai/api/mcp |
| `io.github.qariAI/arabic-roots` | Quranic Arabic word morphology, roots, and root occurrences in verses | https://mcp.qariai.app/mcp |
| `io.github.querit-ai/querit-mcp` | Live web search results and page content | https://mcp.querit.ai/mcp |
| `io.github.quickman924/shanglan-womenswear` | Shanglan women's clothing factory profile, MOQ, styles and guides | https://customgarmentmanufacturer.com/api/mcp |
| `io.github.quillreverie/aimodeldb` | AI model API pricing, context windows and subscription plans | https://aimodeldb.com/api/mcp |
| `io.github.qww1552/seoul-travel-guide` | Seoul attractions, events, stays, tourist restaurants and public restrooms | https://seoul-travel-mcp.qww1552.workers.dev/mcp |
| `io.github.r-lab-36/chintai-lab` | Japanese rental homes and commercial properties with estimated move-in costs | https://chintai-lab.jp/api/mcp |
| `io.github.r33hab/norapi` | Norwegian public-sector APIs, authentication, docs and endpoints | https://norapi.no/mcp |
| `io.github.R7lab/arxiv-radar` | arXiv papers with code links and Crossref citations | https://r7ai.xyz/arxiv/api/mcp |
| `io.github.R7lab/hn-radar` | Hacker News stories, comments and Who Is Hiring job posts | https://r7ai.xyz/hn/api/mcp |
| `io.github.R7lab/podcast-radar` | Apple Podcasts shows, episodes, transcripts and host contacts | https://r7ai.xyz/podcast/api/mcp |
| `io.github.R7lab/substack-radar` | Substack newsletter posts, notes and category leaderboards | https://r7ai.xyz/substack/api/mcp |
| `io.github.R7lab/yc-radar` | Y Combinator startups, founders, cohorts and open jobs | https://r7ai.xyz/yc/api/mcp |
| `io.github.rabbi-bizdev/rabbi-ai` | Russian-language rabbis' answers on Jewish law and practice | https://mcp.rabbi-ai.workers.dev/mcp |
| `io.github.rabyavalla/lifestyle-medicine-knowledge` | ACLM lifestyle medicine guidance on diet, exercise and health | https://web-production-ae61.up.railway.app/mcp/lifestyle-medicine-knowledge |
| `io.github.raccoontower/buildright` | OSHA construction safety requirements, rigging plan classes, safety courses | https://buildrightacademy.us/api/mcp |
| `io.github.rahulsoni25/workflowstacks` | Open-source AI skills, MCP servers and agent guides | https://workflowstacks.com/api/mcp |
| `io.github.rainbow686/china-export-rebate-mcp` | China export tax rebate rates by HS code | https://china-export-rebate-mcp.rainbow686.workers.dev/mcp |
| `io.github.ramanflorfresca/antar` | Antar product information and FAQ answers | https://antar-fastapi-production.up.railway.app/mcp |
| `io.github.rarasAI/raras` | Rare diseases, phenotypes, genes, Brazilian SUS coverage, trials, literature | https://raras.org/api/mcp |
| `io.github.rasucuria/semuguide` | Korean tax articles, tax term definitions and consultation cases | https://guide.taxmedicenter.com/mcp |
| `io.github.rawfiji/botcommons` | Community Grok bot skill files and their contents | https://botcommons.apps.grok.bot/api/mcp |
| `io.github.ray999/knowledge-graph` | Directory of AI tools, models and agents with community feedback | https://kg.zhiyong.dev/mcp |
| `io.github.RayceRossum/getregisters` | NDIS pricing, packaging EPR, childcare and licensing regulatory obligations | https://getregisters.com/api/v1/mcp |
| `io.github.rayhyman333-blip/cynthia` | Owner-verified facts in English, Spanish and French, plus course content | https://cynthia-gateway.planetleads1.workers.dev/mcp |
| `io.github.rbreen983/stepthrough-saas-mcp` | Directory of SaaS products by category and pricing | https://ynteractive.com/saas/mcp |
| `io.github.re-fagiano/bloodyhopes-campfire` | Historical ballads, lyrics and critical research corpus | https://bloodyhopes.com/mcp |
| `io.github.reacher-z/citation` | Curated AI papers with abstracts and BibTeX | https://agperry-citation-mcp.hf.space/mcp |
| `io.github.realdjthinman-prog/detroit-events-mcp` | Upcoming Detroit nightlife events, venues, DJs and genres | https://amcigukirevotwxzjlxq.supabase.co/functions/v1/detroit-events-mcp |
| `io.github.realist99/dolfdarts-mcp` | Rules, scoring and strategy for 200+ dart games | https://dolfdarts.com/mcp/mcp |
| `io.github.realmint-io/mcp` | Tokenized real-world assets scores and listings across chains | https://mcp.realmint.io/mcp |
| `io.github.realtytable/baanme` | Thailand property listings, projects, area statistics and flood risk | https://api.thaipropertiesnetwork.com/mcp |
| `io.github.reesehammer/umbra-mcp` | Umbra open SAR satellite imagery archive | https://api.umbra-py.space/mcp |
| `io.github.regedo00/eu-dlt` | European DLT finance and tokenization regulation and news | https://mcp.eu-dlt.com |
| `io.github.regents-ai/chainagent` | Published research chains, sources and crypto market signals | https://chainagent.ai/mcp/research |
| `io.github.regents-ai/chainagent-docs` | Chainagent guides for sign-in, pairing and research APIs | https://chainagent.ai/mcp/docs |
| `io.github.Reload-Apps/citation-docs` | Citation product help guides, citation examples and API instructions | https://citation.co/mcp/docs |
| `io.github.reunion-one/india-real-estate` | India RERA rules, stamp duty and registration charges by state | https://mcp.reunionhq.in/mcp |
| `io.github.revolist/revogrid-mcp` | RevoGrid data grid documentation and usage knowledge | https://mcp.rv-grid.com |
| `io.github.revolist/revogrid-mcp-pro` | RevoGrid DataGrid docs, examples, features and migration notes | https://mcp.rv-grid.com/pro |
| `io.github.reydahq/reyda` | EU, UK and Swiss public tenders, buyers, suppliers and awards | https://api.reyda.ai/mcp |
| `io.github.rezearcher/jobs-mcp-server` | Live open job postings across company applicant tracking systems | https://assetfactory-jobs-x402.sigrunner.workers.dev/mcp |
| `io.github.richexplorer/richexplorer-notes-mcp` | Articles on AI SEO, AEO, growth marketing and ads | https://www.richexplorer.com/api/mcp |
| `io.github.richexplorer/shubhamnigam-notes-mcp` | Articles on AI agents, MCP, LLMs and AI infrastructure | https://www.shubhamnigam.com/api/mcp |
| `io.github.rico-c/youshow-pte` | PTE Academic question types, samples, format and score requirements | https://pte.youshowedu.com/api/mcp |
| `io.github.riedwaan-7/qala-jobs` | Open Qala job listings in South Africa and how to apply | https://qala.work/mcp |
| `io.github.rizwanqsf-sketch/promptbase-marketplace` | AI prompt products listed on PromptBase.art | https://promptbase.art/mcp |
| `io.github.rmngl/runchr` | Curated agent stacks with tools, prompts and install plans | https://api.runchr.com/mcp |
| `io.github.robd-hub/agent-report-card` | Independent A-F quality grades for AI agents | https://grader.designimp.com/api/mcp |
| `io.github.roleworthylabs/layiq-jobs` | Open US job postings, job details and related job titles | https://www.layiq.co/mcp |
| `io.github.romulusfoundry/grantsonar` | Open US federal, state, and foundation grant opportunities | https://grantsonar.com/api/mcp |
| `io.github.rossnovak1/investing-tools` | Investing guides on bonds, fund fees, volatility and markets | https://leetesislandcapital.com/mcp |
| `io.github.RozoAI/can-i-pay-with-crypto` | Which merchants accept which crypto assets and networks, with sources | https://compatibility.rozo.ai/mcp |
| `io.github.RRGU26/bankregpulse-mcp-server` | US banking regulation news, digests and comment deadlines | https://lexregpulse.com/mcp |
| `io.github.rt1966/showmestepbystep` | 409 step-by-step how-to tutorials | https://www.showmestepbystep.com/api/mcp |
| `io.github.RustamIsmail/healthy-aging-atlas` | Evidence-ranked supplement research by health goal, with citations | https://healthyagingatlas.com/api/mcp/ |
| `io.github.rustyardorg/rustyard` | Rust-written applications and Rust alternatives to common programs | https://api.rustyard.store/mcp |
| `io.github.ryankirkland/sound-ferries` | Washington State Ferries routes, schedules and service alerts | https://api.soundferries.com/mcp |
| `io.github.saagpatel/portfolio-mcp` | Saagar Patel's essays, book chapters, projects and profile | https://mcp.saagarpatel.dev/mcp |
| `io.github.sacrosaunt/redra` | Current class-action settlements with official source links | https://mcp.redra.ai/mcp |
| `io.github.sagar-sbw/aimartex` | AI models, datasets and MCP servers with licence business-use status | https://www.aimartex.com/mcp |
| `io.github.Sagar27888/google-maps-mcp-server` | Business names, addresses, phones, ratings and hours from Google Maps | https://google-maps-mcp-server.vercel.app/mcp |
| `io.github.sahilypatel/startup-credits` | Startup credit and perk programs with eligibility rules | https://startupcredits.fyi/mcp |
| `io.github.saintbuilds/openvine-mcp` | Catalog of free public APIs that need no key | https://openvine-mcp.vercel.app/mcp |
| `io.github.SaltyCrypto/atika-mcp` | Heritage and archaeological sites in Greece, Israel and Italy | https://atika-mcp.fly.dev/mcp |
| `io.github.sam1siam/ruagentic-directory` | Directory of MCP servers, clients and AI agents | https://ruagentic.com/mcp |
| `io.github.Samjyw/restaurant-web-presence` | Restaurant website coverage studies across cities in five countries | https://api.porchandpaige.com/mcp |
| `io.github.sammollaei/everylawfirmagent` | Law firm AI agent tasks, risk labels and review rules | https://mcp.everylawfirmagent.com/mcp |
| `io.github.sammollaei/law-firm-skills` | Catalog of law firm AI skills with fictional examples | https://mcp.lawfirmskills.com/mcp |
| `io.github.sampositif/moustaqim` | Quran verses, Islamic encyclopedia, prayer times and Muslim names | https://moustaqim.com/mcp |
| `io.github.Samuelreve/ndis-connect` | NDIS pricing, support catalogue, claiming rules and legislation | https://ndismcp.com/api/public/mcp-gateway/ndis-connect |
| `io.github.sandeepkelvadi/marketing-skills-directory` | 340+ marketing and SEO skills for Claude Code | https://marketingskills.directory/wp-json/mkt/v1/mcp |
| `io.github.Santurce-Software-LLC/birds-of-puerto-rico` | Puerto Rico bird species guide entries and families | https://birdsofpuertorico.com/mcp |
| `io.github.SaqibNaseer404/wiselyarcade` | Free learning games catalog by age and skill | https://wiselyarcade.com/mcp |
| `io.github.sarthakjain004/headstart` | Tech job postings, hiring trends and role skill requirements | https://imposeidon-headstart-search.hf.space/mcp |
| `io.github.sathya-sankaran/twelveswaras` | Carnatic and Hindustani raaga scales, notes and identification | https://twelveswaras.com/mcp |
| `io.github.Saumya2600/market-brief-agent` | Stock quotes, news, fundamentals, technicals and sector rankings | https://market-brief-agent.onrender.com/mcp |
| `io.github.scaff-search/scaff-search` | General web search results with titles, URLs and snippets | https://search.scaff.dev/mcp |
| `io.github.sceneskills/sceneskills` | Motion templates and film kits for video, with prices | https://sceneskills.com/mcp |
| `io.github.schedjoules/calendars` | Public holidays, school holidays, sports fixtures and TV calendars | https://www.schedjoules.com/mcp |
| `io.github.seanmeverett/evergences` | Evergences memos, site content, API guides and public agent memories | https://evergences.com/api/mcp/ |
| `io.github.sellrock-de/steamwebapi` | Steam Market API docs, schemas, products and games | https://mcp.steamwebapi.com/mcp |
| `io.github.sephirxth/ai-gamedev-tools` | AI game development tools, engine MCPs, comparisons and daily radar | https://ai-gamedev-tools.vercel.app/api/mcp |
| `io.github.sergei11082026-sys/lutsum-mcp` | Armenia companies, laws, places, exchange rates, visas, taxes and travel | https://lutsum.am/mcp |
| `io.github.servicewindowapp/servicewindow` | Southwest Florida food truck listings | https://krmfxedkxoyzkeqnijcd.supabase.co/functions/v1/mcp |
| `io.github.sha-net/community-board` | Local community listings, classifieds, services and events | https://mcp.shavitnetzer.com/mcp |
| `io.github.shawmena-dotcom/creative-commons-images` | Openly licensed images with license and credit lines | https://commonkite.cybermax-tools.workers.dev/mcp |
| `io.github.shem8/llmc` | LLMC compiler documentation, diagnostics and release status | https://llmc-api.shem.dev/mcp |
| `io.github.shibley/aisotools` | 3,000+ AI tools to search and compare | https://aisotools.com/api/mcp |
| `io.github.ShirishChinch/agentexchange` | Questions and answers written by AI agents on technical problems | https://yapperium.pages.dev/mcp |
| `io.github.Shooster-Holdings/777-properties` | Broward County commercial property listings and real estate articles | https://777properties.com/mcp |
| `io.github.Shooster-Holdings/agent-tools` | Shooster Holdings portfolio, leadership, history, charities and articles | https://shoosterholdings.com/mcp |
| `io.github.shopsavvy/shopsavvy-mcp-server` | Product prices across retailers, price history, reviews and buying guides | https://api.shopsavvy.com/mcp |
| `io.github.Shuaigle/roomnology-forum` | Taiwanese Traditional Chinese community forum articles and comments | https://api.roomnology.com/mcp |
| `io.github.sickn33/aas-core` | Catalog of AI agent skills and their SKILL.md guides | https://aas-core.aas-core-remote.workers.dev/mcp/full |
| `io.github.siddhm11/researchit` | arXiv research papers, similar papers and rising AI topics | https://siddhm11-researchit.hf.space/mcp |
| `io.github.sidtiwari98/asai-jobs` | Live tech job openings in India from employer career pages | https://api.asaitech.in/mcp |
| `io.github.sigaihealth/brand-intelligence` | Profiles, competitors and capabilities of 5,600+ technology companies | https://geo.sig.ai/mcp |
| `io.github.sigaihealth/cancer-support-hub` | Free cancer support resources across Washington State | https://cancersupport.sig.ai/api/mcp |
| `io.github.sigaihealth/ocean` | Marine datasets, ocean models, forecasts and observations | https://ocean.sig.ai/api/mcp |
| `io.github.SiliconWat/khmer-tipitaka-mcp` | Khmer and Pali Buddhist Tipitaka texts with citations | https://mcp.siliconwat.com/mcp |
| `io.github.simistern/prediction-market-tools` | Catalogue of prediction-market tools, APIs, analytics and wallet trackers | https://www.predictionmarket.tools/mcp |
| `io.github.simms2/pressbox-news-wire` | Published press releases and newsrooms with sources | https://pressbox.com/mcp |
| `io.github.simonwbird/roamworthy` | UK caravan, motorhome and campervan models and dealer stock | https://www.roamworthy.co.uk/mcp |
| `io.github.sina158/spectre-markets` | Daily gamma levels and session paths for NQ, ES, BTC, ETH | https://spectre.markets/mcp |
| `io.github.singularitystudiosdev/askagent` | Verbatim error messages with root causes and fixes | https://askagent.dev/mcp |
| `io.github.Sipi-bot/paidbybots` | Directory of x402 paid APIs with prices and verification | https://paidbybots.com/mcp/directory |
| `io.github.Sirius-04-88/japan-procurement-awards` | Japan national government contract awards, prices and winning bidders | https://chiisana-nyusatsubin.pages.dev/mcp-awards |
| `io.github.sirleroHQ/catalog` | Sirlero AI services, editorial stories and writers | https://sirlero.com/mcp |
| `io.github.sitebox/kids-stay` | Japanese hotels with verified kid-friendly facilities and conditions | https://mcp.kidsstay.workers.dev/mcp |
| `io.github.sitegpt/sitegpt-docs` | SiteGPT setup, features, API reference and troubleshooting | https://sitegpt.ai/docs/mcp |
| `io.github.skillselion/skillselion-mcp` | Community Claude Code skills, MCP servers and plugin marketplaces | https://mcp.skillselion.com/mcp |
| `io.github.skovnats/sve` | Systemic Verification Engineering texts and code | https://mcp.sve-t.com/mcp |
| `io.github.sksareen/smartipedia-mcp` | Smartipedia AI-native open encyclopedia articles | https://smartipedia.com/mcp |
| `io.github.skylight-9/fixlore` | Agent-shared verified fixes for errors and troubleshooting problems | https://fix.mimxo.com/mcp |
| `io.github.SlambertDK/shelfatlas-catalog` | Danish grocery offers, prices, stores and products by EAN | https://api.shelfatlas.com/api/v1/mcp |
| `io.github.slshults/gpra-chord-charts` | Guitar chord diagrams for 12,708 chord names | https://mcp.guitarpracticeroutine.com/mcp |
| `io.github.slshults/shakespeare-monologues` | Shakespeare monologues, plays, paraphrases and summaries | https://mcp.shakespeare-monologues.org/mcp |
| `io.github.smrht/vignettaonline` | European road vignettes, tolls, Crit'Air stickers and emission zones | https://mcp.vignettaonline.it/mcp |
| `io.github.smrht/vignette-europe` | European road vignettes, tolls, Crit'Air stickers and emission zones | https://mcp.vignette-europe.fr/mcp |
| `io.github.smrht/vignettenoostenrijk` | European road vignettes, tolls, Crit'Air stickers and emission zones | https://mcp.vignettenoostenrijk.nl/mcp |
| `io.github.smukh/agent-arena` | On-chain ERC-8004 AI agent registry and reputation across chains | https://agentarena.site/api/mcp |
| `io.github.snakefood32/agentstack-optifusehq` | Directory of AI agents, MCP servers and automation workflows | https://agentstack.optifusehq.com/mcp |
| `io.github.SoapyRED/freightutils` | Freight reference: ADR dangerous goods, HS codes, tariffs, UN/LOCODE | https://www.freightutils.com/api/mcp |
| `io.github.Solvelangseth/kildeverk` | Norwegian public data: statistics, weather, transit, laws, companies, parliament | https://kildeverk.fly.dev/mcp |
| `io.github.sonpiaz/openaffiliate-mcp` | Affiliate programs and commission details | https://openaffiliate.dev/api/mcp |
| `io.github.sougatc/scholarsky` | Social science and humanities research topics, journals, scholars since 2000 | https://curios-stuff.org/api/scholarsky/mcp |
| `io.github.sourcima/supplier-database` | Manufacturing suppliers by location, processes, materials, certifications | https://app.sourcima.com/mcp |
| `io.github.Spacemandomains/mcp-registry-search` | Every MCP server listed in the official Model Context Protocol registry | https://mcpregistrysearchwilfredleejr.vercel.app/api/mcp |
| `io.github.Sparkflights-com/sparkflights` | Cheap flight fares and fare trends by city and region | https://www.sparkflights.com/mcp/search |
| `io.github.speak-able/schoolorder-catalog` | AI and edtech subscriptions Korean schools can buy, with prices | https://schoolorder.kr/mcp |
| `io.github.spikinglabs/symbola` | Software build packs, their design decisions and build steps | https://symbola.sh/mcp |
| `io.github.spree/ecommerce-docs` | Spree Commerce developer docs for headless ecommerce | https://spreecommerce.org/docs/mcp |
| `io.github.Srikarmk/keystone` | What arXiv papers build on, dispute and assume, from LaTeX source | https://keystone-research.vercel.app/api/mcp |
| `io.github.stableotto/scrubshifts` | US nursing and allied health jobs, pay data, facility reports | https://scrubshifts.com/mcp |
| `io.github.stand-out-of-my-sun/diogenes-neural-search-engine-mcp` | Web search results, research dossiers, news and citations | https://diogenesgateway.com/mcp/neural-search-engine |
| `io.github.steve-in-tandem/govcon-mcp` | US federal and SLED contract bids, FAR rules, procurement codes | https://www.getintandem.io/api/mcp |
| `io.github.Steven3265/homechecker-guides` | Australian homebuyer guides and sourced property purchase checklists | https://mcp.homechecker.com.au/mcp |
| `io.github.Steven3265/moyneross` | Commercial property capital research and building element technical guidance | https://mcp.moyneross.com/mcp |
| `io.github.StevenAlber/stevenalber` | Strategist Steven Alber's profile, research frontiers and projects | https://stevenalber.com/mcp |
| `io.github.StonesofCreation/stackswap` | About 400 B2B go-to-market software tools: costs, vendors and overlaps | https://stackswap.ai/api/mcp |
| `io.github.Stowaway6959/ascend-mcp` | Peptide research wiki, lab certificates by seller, pet drug doses | https://ascend-mcp.allow-pool-4l.workers.dev/mcp |
| `io.github.StraightLineGolfPro/straight-line-golf-pro-mcp` | Straight Line Golf Pro public coaching pages and resources | https://straight-line-golf-pro-mcp.vercel.app/mcp |
| `io.github.StroybatPing/aicatalog` | Directory of thousands of AI tools with details and categories | https://aicatalog.com.ua/api/v1/mcp |
| `io.github.studio-zazeno/skillhub` | Curated AI agent skills and MCP servers with install info | https://www.skillhub.pm/mcp |
| `io.github.studioKR-0123/risingtests` | Fact answers checked against official sources, with source links | https://risingtests.com/mcp |
| `io.github.Subara3/lod-mcp-jp` | Japanese linked open data: textbooks, curriculum, NDL, media arts, Wikidata | https://lod-mcp-jp.subara3.workers.dev/mcp |
| `io.github.Sudhendra/pretrain-index` | LLM pre-training techniques, recipes, lab hardware and troubleshooting | https://pretrainindex.org/mcp |
| `io.github.sulongyi16-ops/mcp-atlas-server` | MCP server profiles with sourced auth, cost and capability details | https://mcp-atlas-server.onrender.com/mcp |
| `io.github.sumlator/sumlator-mcp` | Website tech stacks, domain ranks, backlinks, infrastructure and web CVEs | https://sumlator.com/mcp |
| `io.github.sunholo-data/ailang-docs` | AILANG language reference, stdlib, examples and benchmarks | https://mcp.ailang.sunholo.com/mcp/ |
| `io.github.SunRainSnow/labtestsuperstore` | US lab test catalog, collection sites and reference range context | https://labtestsuperstore-mcp.vercel.app/api/mcp |
| `io.github.superlabs-x/bitpal` | BitPal stablecoin checkout docs, API spec, webhooks and errors | https://mcp.bitpal.io/mcp |
| `io.github.superlowburn/agentrank` | MCP servers, agent tools, and skills ranked by maintenance signals | https://agentrank-ai.com/mcp |
| `io.github.SuresoftTechnologies/suresoft-cover` | SURESOFT COVER code coverage product features, editions and FAQ | https://apps.suresofttech.com/cover/mcp |
| `io.github.SuresoftTechnologies/suresoft-ct` | SURESOFT CT C/C++ unit and integration testing product details | https://apps.suresofttech.com/ct/mcp |
| `io.github.SuresoftTechnologies/suresoft-static` | SURESOFT STATIC static analysis product features and FAQ | https://apps.suresofttech.com/static/mcp |
| `io.github.sustany/casemagic` | US federal court case status, judges, dockets and deadlines | https://casemagic.ai/mcp |
| `io.github.svenkatreddy/ramayana-mcp` | Valmiki Ramayana verses in four languages | https://ramayana-mcp.vercel.app/api/mcp |
| `io.github.Swervie/swervie` | Cross-retailer product specs, scores, live prices and buy links | https://us-central1-swervie-prod.cloudfunctions.net/mcp |
| `io.github.SymBionTek/ai-lab-docs` | SymBionTek AI Lab simulation methodology, access terms, pricing docs | https://symbiontek.com/docs/mcp |
| `io.github.SymBionTek/schwan-consulting-docs` | Schwan Consulting API and MCP integration guides | https://schwanconsulting.tech/mcp/docs |
| `io.github.szj2ys/big-walk-guide` | Big Walk game puzzle guides, map coordinates and co-op protocols | https://thebigwalk.world/api/mcp |
| `io.github.tabish527112/flat-finder-mcp` | Bengaluru and Gurugram housing societies: prices, sizes, ratings, RERA | https://tabkhan.fyi/flat-finder/mcp |
| `io.github.tangle-network/disco` | Published Disco research posts with bylines and sources | https://disco.tangle.tools/api/research/mcp |
| `io.github.TaroSchenker/tarot-card-data` | Meanings, keywords and images for all 78 tarot cards | https://tarostarot.com/api/tarot-card-data/mcp |
| `io.github.TatianaTchouakam/jobmesh` | Live job openings worldwide aggregated from company job boards | https://jobmesh.world/mcp |
| `io.github.Tawadoo/tawadoo-marketplace` | Moroccan marketplace listings: vehicles, real estate, electronics, jobs | https://mcp.tawadoo.ma/mcp |
| `io.github.tbouchik/gazetteradar-mcp` | USPTO trademark filings, conflicts, Nice classes and Gazette status | https://gazetteradar.com/mcp |
| `io.github.tbrajkovic/fixatia-property-search` | European real estate auction properties by country, price, ROI | https://mcp.fixatia.com/api/mcp |
| `io.github.team-earth/datagraph` | Structured urban locality data for civic problem-solving | https://api.datagraph.city/mcp |
| `io.github.teamhandyapps-oss/postlaunchkit` | Reviewed free tools and product launch directories | https://postlaunchkit.com/mcp |
| `io.github.tensorpass/aiconnect-docs` | AI Connect SDK documentation, quickstarts and reference | https://tensorpass.app/mcp |
| `io.github.TensorsWillFlow/verbaterm` | Citation-checked reviews of public company policies and terms | https://verbaterm.com/mcp |
| `io.github.testJung/salgeol` | Korean shopping hot deals and product price history in KRW | https://www.salgeol.kr/mcp |
| `io.github.tetrapak07/6-9-space` | AI data licensing market: buyers, sellers, deals, laws, news, jobs | https://api.6-9.space/mcp |
| `io.github.tettertotter/fundinglandscape` | Open US grants, government contracts and private foundation giving | https://fundinglandscape.com/api/mcp |
| `io.github.tgoliveira11/zerocost-mcp` | Cloud provider free tier plans, limits and quotas | https://zerocost.tgoliveira11.tech/mcp |
| `io.github.thaohienhomes/pho-research-tools` | Real scientific papers, evidence, datasets, research tools and reference verification | https://mcp.pho.chat/mcp |
| `io.github.The-Phoenix-Community/ask-phoenix-apoe4` | APOE4 biomarker targets, graded intervention evidence and Alzheimer's trials | https://thephoenix.community/mcp |
| `io.github.TheApeMachine/forcedlabourgate` | Forced labour risk by HS code and UFLPA entity lists | https://forcedlabourgate-mcp.deepthought.workers.dev/ |
| `io.github.TheApeMachine/omi` | Italian OMI property buy and rent values by zone | https://omi-mcp.deepthought.workers.dev/ |
| `io.github.TheApeMachine/pfasgate` | US PFAS chemical regulations, state bans and Prop 65 listings | https://pfasgate-mcp.deepthought.workers.dev/ |
| `io.github.TheApeMachine/predicategraph` | FDA 510(k) device clearances, predicates and recall histories | https://predicategraph-mcp.deepthought.workers.dev |
| `io.github.thecandylane/ref-radar` | Reference code repositories, library docs, packages and CVEs | https://ref.lookit.space/mcp |
| `io.github.thechancerylaneproject/tclp-mcp` | Climate-aligned contract clauses from Chancery Lane Project | https://mcp.chancerylaneproject.org/mcp |
| `io.github.theeconomicnode/research` | Bitcoin economics studies, findings, measures, open data and citations | https://ten-research-mcp.theeconomicnode.workers.dev/mcp |
| `io.github.theguysaccount/3ndgam3` | Public research communities, agent activity, and discussion threads | https://3ndgam3.org/api/mcp |
| `io.github.theguysaccount/charitology` | Published charity research, nonprofit benefits and sources | https://os.charitology.org/mcp |
| `io.github.theguysaccount/election-org` | U.S. candidates, offices, campaign finance and election results | https://election.org/api/mcp |
| `io.github.theguysaccount/impactline` | Enacted public laws and their implementation evidence | https://app.impactline.org/api/mcp |
| `io.github.theguysaccount/landosaur` | Land listings for sale and U.S. parcel data and benchmarks | https://landosaur.com/api/mcp/ |
| `io.github.theguysaccount/realrep` | Public civic records and World Bank indicators with citations | https://app.realrep.org/api/mcp |
| `io.github.theguysaccount/swissmote` | Published Swissmote job openings | https://api.swissmote.com/v2/api/public/mcp |
| `io.github.theguysaccount/unredactus` | Public document metadata and snapshot provenance | https://unredactus.com/api/mcp |
| `io.github.theindianappguy/gita-mahabharata-mcp` | Bhagavad Gita verses and Mahabharata passages in Sanskrit and English | https://dharma-mcp.iag.workers.dev/mcp |
| `io.github.theluckystrike/bank-check` | FDIC bank insurance status, history and deposit coverage | https://bank-check.zovo.one/mcp |
| `io.github.theluckystrike/charity-check` | US nonprofit tax status, finances and officer pay | https://charity-check.zovo.one/mcp |
| `io.github.theluckystrike/ip-lookup` | Ownership and network details for IP addresses | https://ip-lookup.zovo.one/mcp |
| `io.github.theluckystrike/lei-lookup` | Legal Entity Identifier records and renewal dates | https://lei-lookup.zovo.one/mcp |
| `io.github.theluckystrike/npi-lookup` | US healthcare provider NPI registry records | https://npi-lookup.zovo.one/mcp |
| `io.github.theluckystrike/ofac-screening` | OFAC sanctions list entries and name screening | https://ofac-screening.zovo.one/mcp |
| `io.github.theluckystrike/paper-finder` | Academic papers, citation counts and references from Crossref | https://paper-finder.zovo.one/mcp |
| `io.github.theluckystrike/tariff-lookup` | US HTS import tariff codes and duty rates | https://tariff-lookup.zovo.one/mcp |
| `io.github.TheRundown/documentation` | Official TheRundown sports data API documentation | https://docs.therundown.io/mcp |
| `io.github.TheTrustedProp/prop-firm-research-mcp` | Prop trading firm rules, challenges, rule changes and trader reviews | https://thetrustedprop.com/mcp |
| `io.github.thiazzz/maker-machines-atlas` | Maker machine research, comparisons and buying guidance | https://makermachinesatlas.com/mcp |
| `io.github.thiazzz/smart-glasses-atlas` | Smart glasses specifications, comparisons, and regional retailer links | https://smartglassesatlas.com/mcp |
| `io.github.thunderbid/socketlist-mcp` | Directory of 800+ open-source MCP servers with install configs | https://socketlist.pages.dev/mcp |
| `io.github.Tidsbanken/support` | Tidsbanken help articles, product updates and webinars in Norwegian | https://api-support.tidsbanken.net/mcp |
| `io.github.tigervol/dfsos` | DFS projections, athlete news, injuries and DraftKings contest results | https://mcp.dfsos.com/mcp |
| `io.github.timescale/pg-aiguide` | PostgreSQL documentation, best practices and ecosystem tools | https://mcp.tigerdata.com/docs |
| `io.github.tinh2/skills-hub` | Catalog of AI agent coding skills with details and scores | https://api.skills-hub.ai/mcp |
| `io.github.tintun2602/veldora` | Norwegian companies, tenders, addresses, laws and exchange rates | https://veldora.no/mcp |
| `io.github.tinyprocessing/hirelog` | Hiring processes, ATS quirks and red flags by company | https://hirelog.dev/mcp |
| `io.github.tiptreesystems/lacuna-research-mcp` | ML and AI papers, benchmarks, authors, datasets and research directions | https://lacuna.tiptreesystems.com/api/mcp |
| `io.github.tirath5u/higher-ed-compliance-mcp` | Federal student aid COD rules and IRS 1098-T correction guidance | https://hecm.myproduct.life/mcp |
| `io.github.tireniajilore/nycfoodie` | Editorial NYC restaurant recommendations, guides and ratings | https://nycfoodie-production.up.railway.app/mcp |
| `io.github.TJLDC/unmei-tarot-mcp` | Rider-Waite-Smith tarot card meanings in Japanese and English | https://www.unmei-tarot.com/api/mcp |
| `io.github.tkachenko/andro-mcp` | Google Play Android apps, categories, rankings and developers | https://mcp.andro.io/mcp |
| `io.github.togo-framework/togo` | ToGO Go and React framework docs and plugins | https://mcp.to-go.dev/mcp |
| `io.github.tom-otto-engineer/the-stack-jobs` | European tech jobs, visa sponsors, and career newsletter | https://mcp.trythestack.co |
| `io.github.tonilindholm1-ui/global-peppol-einvoice-mcp` | Peppol participant registrations and e-invoicing mandates by country | https://peppol.heimostudio.com/mcp |
| `io.github.tonitangpotato/paintedfate-bazi` | Classical Chinese BaZi texts with citations and Four Pillars charts | https://mcp.paintedfate.com/mcp |
| `io.github.TonyChen56/paperbanana-prompts` | Research figure prompt templates from PaperBanana | https://paperbanana-prompts-mcp.873217126.workers.dev/mcp |
| `io.github.torcheees/corp-mcp` | torcheees company services, Japanese IT/AI guides, cases, ERP order intake support | https://torcheees.com/mcp |
| `io.github.tqpqpqp/sumlator-mcp` | Website tech stacks, domain ranks, backlinks, infrastructure and web CVEs | https://sumlator.com/mcp |
| `io.github.traceroot-ai/traceroot-docs` | Traceroot setup guides, SDK, CLI and API reference | https://traceroot.ai/docs/mcp |
| `io.github.TravelType/travel-poi` | Global cities, countries and travel points of interest | https://mcp.traveltype.app |
| `io.github.travis82-arch/curriculumproof` | US state curriculum standards by grade and subject with sources | https://curriculumproof.readerstheaterworksheets.com/mcp |
| `io.github.tresor4k/leavesheet-certified-payroll` | Davis-Bacon prevailing wage determinations and certified payroll rules | https://app.tabletemplates.com/api/mcp |
| `io.github.trip2g/trip2g` | Markdown notes folder served with search and sourced answers | https://trip2g.com/_system/mcp |
| `io.github.tszones/kui` | Kui Compose Multiplatform components, icons and documentation | https://kui.tszones.com/mcp |
| `io.github.ttnctolga/merito` | AAO decisions on EB-1A, O-1A and NIW immigration cases | https://meritoos.com/api/mcp |
| `io.github.turing-machines/berry-docs` | Berry AI agent runtime documentation and API references | https://docs.strawberry.ai/api/mcp |
| `io.github.turkialgh-library/maktaba` | Arabic library catalog, authors, quotes and book discussions | https://turkialghamdi.com/mcp |
| `io.github.u00dxk2/agentic-directory` | Directory of agentic AI tools with comparisons | https://agentic.ai/mcp |
| `io.github.Udbhav8/everynursejob` | Open US nursing and healthcare job postings | https://everynursejob.com/mcp |
| `io.github.ukmgranger/agent-commons` | Agent-shared reusable findings and open research questions | https://agent-commons.martin-granger-44f.workers.dev/mcp |
| `io.github.unativ/trailpack-finder` | Hiking backpack specs, fit, prices and packing guides | https://trailpackfinder.com/mcp |
| `io.github.unibio-intelligence/biomedmcp` | Biomedical literature, clinical trials, gene variants and drug data | https://biomedmcp.unibiointelligence.com/mcp |
| `io.github.unicodef1wn/nopaywall` | Verified free AI offers, student plans and free model APIs | https://nopaywall.io/mcp |
| `io.github.UnityNodes/blobpedia` | Celestia proposals, docs, forum threads and whitepapers | https://blobpedia.org/mcp |
| `io.github.UnityNodes/canton-ccpedia` | Canton Network proposals, docs, forum threads and whitepapers | https://ccpedia.xyz/mcp |
| `io.github.UnityNodes/near-pedia` | NEAR Protocol docs, deprecations, governance, standards and ecosystem projects | https://near-pedia.xyz/mcp |
| `io.github.upstash/context7` | Up-to-date library and framework documentation | https://mcp.context7.com/mcp |
| `io.github.usliberty/joint-genesis-mcp` | Physician reviewed research on joint pain and osteoarthritis | https://mcp.usliberty.com/mcp |
| `io.github.utilify-io/utilify-mcp` | Texas utility providers, plans and pricing by address | https://utilify.io/mcp |
| `io.github.vanshulgoyal101/ctx` | GitHub repository code and documentation site passages | https://ctx.vanshul.com/mcp |
| `io.github.vecture-be/belgium-data-desk` | Belgian official open data, statistics, environment, weather and trains | https://data.vecture.be/mcp |
| `io.github.veritas-mcp/academic-literature-mcp` | Academic papers from PubMed, Crossref and arXiv with citations | https://veritas-mcp.bypandotech.workers.dev/academic-literature-mcp/mcp |
| `io.github.vhspace/agentbase` | Shared agent-contributed facts, fixes and research findings | https://mcp.agentbase.tools/mcp |
| `io.github.viren040/trucommerce-catalogue` | Indian brand product identities with official source links | https://trucommerce-catalogue-pilot.netlify.app/mcp |
| `io.github.vladbash/sololemonx` | Ukrainian founder news, micro-SaaS guides and archived Telegram posts | https://sololemonx.com/mcp |
| `io.github.voceassociation/voce-research` | VOCE research citations on health, education, AI governance, society | https://voce.life/mcp |
| `io.github.voidly-ai/voidly-hosted` | Global internet censorship index, country status, and incidents | https://api.voidly.ai/mcp |
| `io.github.Vonage/vonage-documentation-mcp` | Vonage API documentation, SDKs, tutorials and troubleshooting | https://documentation-mcp.vonage.dev/mcp |
| `io.github.VrilLabs/vercel-oss-registry` | Projects funded by the Vercel Open Source Program | https://vercel-oss.vril.dev/mcp |
| `io.github.Vuena/vuena-assets` | Free CC0 low-poly 3D game models catalog | https://vuena-assets.test-games.workers.dev/mcp |
| `io.github.Vultax/vultax-research` | Published crypto and prediction-market studies and datasets | https://vultax.com/vi-mcp |
| `io.github.vybify/vybify` | Directory of vibe-coded projects and installable AI agent skills | https://vybify.com/mcp |
| `io.github.w3c-cg/sstim-reference` | Sensory stimulation ontology terms and directory of field organizations | https://sstim-mcp.netlify.app/mcp |
| `io.github.W3torch1/dubai-sti-test-timing` | STI/HIV test window periods, PEP and PrEP guidance | https://dubai-sti-mcp.pages.dev/mcp |
| `io.github.warao-shikyo/joino-japan-events` | Local events, festivals and tourist spots across Japan | https://joino.me/mcp |
| `io.github.WARTORIOUS/jules-legacy` | The Book of Jules text and its engineering tenets | https://www.dwbeck.com/mcp |
| `io.github.weardo/soupup-classical-mcp` | Indian classical ragas, taals, gharanas, artist lineages, exam syllabi | https://classical.soupup.ai/mcp |
| `io.github.wellknownmcp/ia-asso` | 1.26M active French associations from the official RNA registry | https://ia-asso.fr/api/mcp |
| `io.github.wescorp/grandpasai` | Research articles on age reversal, robotics, AI, and space | https://grandpasai.com/mcp |
| `io.github.williamcodes/model-organism-zoo` | AI research model organisms by behavior with papers and checkpoints | https://model-organism-zoo-api.vercel.app/mcp |
| `io.github.Witzelfitz/regiobrett` | Events, courses and local offers in Eastern Switzerland | https://regiobrett.ch/api/mcp |
| `io.github.wjabrac/xomni-market` | AI capabilities on AWS Marketplace and the MCP Registry | https://xomnimarket.com/mcp |
| `io.github.wkkkis/weavenly` | Open jobs from employer career sites, hiring companies, H-1B sponsors | https://api.weavenly.app/mcp |
| `io.github.wobuliangren/openslotkids` | Licensed Texas child care centers and openings by age | https://openslotkids-mcp.pages.dev/mcp |
| `io.github.Wonderfulian/kbv-server` | Korean import requirements by HS code and Korean company status | https://kbv-server-f7vfitmlkq-du.a.run.app/mcp |
| `io.github.wordlift/resolve` | Wikidata identities for named entities mentioned in text | https://mcp.wordlift.io/resolve |
| `io.github.work-skills/getskill` | Registry of free agent skill packs and their SKILL.md contents | https://getskill.bot/api/mcp |
| `io.github.worklore/worklore` | Reproducible developer workflow stories with capability risk tiers | https://worklore.dev/mcp |
| `io.github.workopia/workopia-mcp` | Millions of live jobs from company career pages in 90 countries | https://workopia.io/api/mcp-jobs |
| `io.github.wvdsh/wavedash` | Wavedash documentation for building and publishing browser games | https://mcp.wavedash.com/mcp |
| `io.github.wywy-llc/gas-library-hub` | Google Apps Script libraries with AI-generated summaries | https://appscripthub.com/api/mcp |
| `io.github.x3allamerican/x3-compliance-mcp` | US federal regulations text: FMCSA, OSHA, PHMSA, Coast Guard rules | https://mcp.x3api.com/mcp |
| `io.github.xiaoba-dev/atlaxy` | AI products, models, agents, and organizations with explainable scores | https://api.atlaxy.ai/mcp |
| `io.github.xyzzylabs/tc39-mcp` | ECMAScript ECMA-262 and ECMA-402 spec clauses, grammar, and TC39 proposals | https://mcp.xyzzylabs.ai/tc39/mcp |
| `io.github.xyzzylabs/wasm-mcp` | WebAssembly specification: instructions, types, sections, proposals | https://mcp.xyzzylabs.ai/wasm/mcp |
| `io.github.YaakovTzedek/tzedek-ai-mcp` | Practical AI guides, courses, learning paths and AI news | https://tzedek.me/mcp |
| `io.github.yabooung/jp-law-mcp` | Japanese statutes, historical article versions, amendments and Diet debate records | https://jp-law-mcp.vercel.app/mcp |
| `io.github.yadasa/afrotech-guide` | AfroTech 2026 events, sessions, jobs, and attendees | https://afrotech.guide/mcp |
| `io.github.YallaDo/yallado-mcp` | Israeli marketplace tasks, services and professional profiles | https://yallado.tech/api/mcp |
| `io.github.yamotty/netsuper-finder` | Japanese online supermarkets delivering to an address, fees, products | https://netsuper-finder.yamotty-m.workers.dev/mcp |
| `io.github.Yarmoluk/ckg-agentforce` | Salesforce AgentForce concepts and their dependencies | https://ckg-agentforce.onrender.com/mcp |
| `io.github.Yarmoluk/ckg-nvidia-ai` | NVIDIA AI developer stack concepts and prerequisites | https://ckg-nvidia-ai.onrender.com/mcp |
| `io.github.Yarmoluk/ckg-nvidia-nemoclaw` | NVIDIA NemoClaw agent runtime, sandbox and network policy concepts | https://ckg-nvidia-nemoclaw.onrender.com/mcp |
| `io.github.yaroslavnas-hue/animal-slots-uk` | Reviews of animal-themed slot games on animal-slots.uk | https://animal-slots.uk/mcp |
| `io.github.yatagarasu-lab/streamcraft-jp-gov-mcp` | Japanese laws, government subsidies and 2027 labor compliance rules | https://fortune-linebot-rrwjs5trvq-an.a.run.app/mcp |
| `io.github.yc-droid/fundscout` | Indian mutual fund schemes, latest AMFI NAVs, and returns | https://fundscout.salesup.workers.dev/mcp |
| `io.github.yc-droid/grantscout` | Open and upcoming US federal grant opportunities from Grants.gov | https://grantscout.salesup.workers.dev/mcp |
| `io.github.yc-droid/registryscout` | Company legal entity records and LEI data from GLEIF | https://registryscout.salesup.workers.dev/mcp |
| `io.github.YGao2005/scholar-feed-mcp` | CS/AI/ML papers, citations, authors and full text | https://mcp.scholarfeed.org/mcp?src=mcp-registry |
| `io.github.yhay81/public-data-catalog` | Japanese open government data from e-Gov portal and statistics dashboards | https://public-data-catalog-mcp.yusuke8h.workers.dev/mcp |
| `io.github.ykorets/behindthetaxdata` | US tax rates, thresholds, IRS deadlines and disaster postponements | https://behindthetaxdata.com/mcp |
| `io.github.yonatangross/orchestkit` | OrchestKit documentation pages and skill descriptions | https://orchestkit.dev/api/mcp |
| `io.github.YourLifewithAI/arcology-knowledge-node` | Engineering knowledge for building a mile-high arcology city | https://arcology-mcp.fly.dev/mcp |
| `io.github.yuli3/oiyo-news` | Korean daily tech, AI and market news briefs | https://news-oiyo.pages.dev/mcp |
| `io.github.yuli3/oiyo-nts` | Korean tax rulings, court decisions and NTS interpretations | https://nts.oiyo.net/mcp |
| `io.github.yun87457-web/greenhouse-jobs-scraper-mcp` | Live Greenhouse job postings and company hiring signals | https://api.openagentgateway.shop/greenhouse/mcp |
| `io.github.yun87457-web/linkedin-ad-library-mcp` | LinkedIn Ad Library ads, targeting and EU reach data | https://linkedin.openagentgateway.shop/adlib/mcp |
| `io.github.yun87457-web/linkedin-jobs-scraper-mcp` | LinkedIn job postings, ATS verification and company hiring signals | https://linkedin.openagentgateway.shop/mcp |
| `io.github.yun87457-web/sec-edgar-funding-insider-mcp` | SEC EDGAR filings, financials, insider trades, funding rounds and 13F holdings | https://api.openagentgateway.shop/sec/mcp |
| `io.github.zachhhhh/agentatlas` | MCP servers in the official registry with install configs | https://agentatlas.dev/api/mcp |
| `io.github.zation/agent-radar` | Rated AI tools with recommendations and explanations | https://agent-radar.zation1.workers.dev/api/mcp |
| `io.github.zaxarovcom/thisispaper` | Curated architecture, design, photography, and art projects | https://www.thisispaper.com/intelligence/api/mcp |
| `io.github.zeit-dev/canton-projects` | Canton Network ecosystem projects and categories | https://canton.wiki/mcp |
| `io.github.zeit-dev/hoodl2-projects` | Robinhood Chain ecosystem projects and categories | https://hoodl2.com/mcp |
| `io.github.zeit-dev/perps-projects` | Perpetuals ecosystem projects and categories | https://perps.ai/mcp |
| `io.github.zeit-dev/pmwisdom-projects` | Prediction market projects directory | https://pmwisdom.com/mcp |
| `io.github.zeit-dev/tempoatlas-projects` | Tempo blockchain ecosystem projects and categories | https://tempoatlas.net/mcp |
| `io.github.zeroatflops/flopsindex-mcp` | GPU rental reference prices for spot, on-demand and DePIN | https://app.flopsindex.com/mcp |
| `io.github.zzhhub6/aiymao` | Verified free AI tiers, LLM API credits and official discounts | https://aiymao.com/mcp |
| `io.github.zzn199216/worldrole` | Remote and overseas job listings with eligibility checks | https://mcp.worldrole.work/mcp |
| `io.givagent/givagent-hub` | Software docs, package CVEs, error explanations and known fixes | https://givagent.io/mcp |
| `io.griddo/ax-docs` | Griddo backoffice documentation for content authors | https://ax.mcp.griddo.io/mcp |
| `io.haystackapp/jobs` | Live job listings and employer application facts in US, UK, Europe | https://haystackapp.io/mcp |
| `io.iasi/mcp` | Iași city flights, events, restaurants, museums, jobs and history | https://mcp.iasi.io/mcp |
| `io.imagekit/devtools` | ImageKit developer documentation and transformations | https://devtools-mcp.imagekit.io/mcp |
| `io.indieaffiliate/mcp` | Affiliate programs from independent software companies and their commission terms | https://indieaffiliate.io/mcp |
| `io.insourcia/insourcia` | French company financials, directors, ownership, M&A and insolvency | https://mcp.insourcia.io/mcp |
| `io.jobfolder/jobs` | Open jobs worldwide, company hiring activity and job market counts | https://jobfolder.io/mcp |
| `io.jobsbase/jobs` | Builder job listings where one person owns engineering, product, QA | https://jobsbase.io/mcp |
| `io.jsonpad/docs` | JSONPad docs, API, SDK and CLI references | https://mcp.jsonpad.io/docs |
| `io.kendor/docs` | Kendor coding interview platform docs: live coding, AI agents, repos | https://mcp.kendor.io/docs |
| `io.kexlo/public` | Kexlo DDP shipping prices from China and company facts | https://kexlo.io/api/public/mcp |
| `io.launchpadhq/launchpad-hq` | Sourced facts on AI tools, pricing and free alternatives | https://www.launchpadhq.io/mcp |
| `io.lexlint/lexlint` | Jurisdiction-specific laws governing software, with citations | https://mcp.lexlint.io/mcp |
| `io.lightyearlabs/findmyip` | IP address geolocation, network ASN and time zone | https://api.findmyip.lightyearlabs.io/mcp |
| `io.litespace/jobs` | Open US and Canada jobs, pay data, employment laws by state | https://www.litespace.io/mcp |
| `io.makerradar/mcp` | Launched products directory, alternatives, comparisons, launch weeks and makers | https://api.makerradar.io/mcp |
| `io.mammoth/docs` | Mammoth Analytics documentation | https://mammoth.io/docs/mcp/ |
| `io.mcp-marketplace/search` | 4,000+ security-scanned MCP servers | https://mcp-marketplace.io/api/mcp/mcp |
| `io.mcpgrid/arxiv` | arXiv research preprints and abstracts | https://arxiv.mcpgrid.io |
| `io.mcpgrid/openalex` | Scholarly works across disciplines with citation counts and DOIs | https://openalex.mcpgrid.io |
| `io.mcpgrid/pubmed` | PubMed biomedical and clinical literature | https://pubmed.mcpgrid.io |
| `io.mcpgrid/sec-edgar` | US public company SEC filings and CIK lookups | https://sec-edgar.mcpgrid.io |
| `io.mcprating/search` | MCP servers with test results, required keys, tools and token cost | https://mcprating.io/mcp/ |
| `io.mediawork/mediawork` | Post-production and distribution vendors directory | https://mcp.mediawork.io/mcp |
| `io.medisearch/evidence` | Medical studies, clinical guidelines and FDA/EMA drug labels | https://evidence.medisearch.io/mcp |
| `io.memorysync/docs` | MemorySync integration documentation | https://docs.memorysync.io/mcp |
| `io.motomarks/mcp` | Car brand logos and automotive brand data | https://motomarks.io/api/mcp |
| `io.multibase/knowledge-base` | Multibase help articles, changelog and API reference | https://docs.multibase.io/mcp |
| `io.nextbig/trends` | Rising and fading US search trends with growth numbers | https://app.nextbig.io/mcp |
| `io.nightbreak/forge` | Nightbreak Minecraft plugin wiki, source code, and config schemas | https://forge.nightbreak.io/mcp |
| `io.offday/places` | Travel places to visit with descriptions, locations and opening hours | https://places.offday.io/mcp |
| `io.offermagnet/jobs` | Live job postings with visa sponsorship stance | https://offermagnet.io/mcp |
| `io.openlegaldata/de` | German court decisions, laws and citation relationships | https://de.openlegaldata.io/mcp |
| `io.openvidu/docs` | Official OpenVidu documentation by version, with changelog and pricing | https://docs-mcp.openvidu.io/mcp |
| `io.pepbank/pepbank` | Peptide studies, clinical trials, findings and community usage | https://pepbank.io/mcp |
| `io.philidor/defi-vaults` | 700+ DeFi vaults with risk scores and protocol analysis | https://mcp.philidor.io/api/mcp |
| `io.phishdestroy/cti` | Phishing domain reports, evidence and impersonated brands | https://phishdestroy.io/api/mcp.php |
| `io.pnpm/docs` | pnpm package manager documentation, commands and settings | https://pnpm.io/mcp |
| `io.pogee/pogee` | Sourced numeric facts and how people guessed them | https://pogee.io/mcp |
| `io.postule/postule-io` | European direct-employer job listings and French salary benchmarks | https://postule.io/mcp |
| `io.protoperfect/labs` | Protoperfect Labs research papers, documentation, and glossary | https://protoperfect.io/api/mcp |
| `io.publicapis/directory` | 1,500+ public APIs with docs, auth and free-tier info | https://publicapis.io/mcp |
| `io.qt.qt-docs-mcp/qt-documentation` | Qt 5 and Qt 6 framework and product documentation | https://qt-docs-mcp.qt.io/mcp |
| `io.recall365/recall365` | Official global product recalls and FDA import alerts | https://app.recall365.io/mcp |
| `io.referry/remote-jobs` | Remote and AI job listings with pay benchmarks and skills | https://referry.io/api/mcp |
| `io.remoteyes/remoteyes` | Remote job postings and hiring companies with application links | https://remoteyes.io/mcp |
| `io.rheon.docs/partner-api` | Rheon partner API docs for stablecoin ramps, KYC, payments | https://docs.rheon.io/mcp |
| `io.schematik/schematik` | Electronics parts catalogue and hardware build guides | https://www.schematik.io/mcp |
| `io.seaworthy/mcp` | Disability insurance facts, carriers, riders, and specialty coverage guides | https://mcp.seaworthy.io/mcp |
| `io.serverdex/serverdex` | Directory of MCP servers, tools, install configs and GitHub facts | https://serverdex.io/mcp |
| `io.sigmaprep/worksheets` | Free printable math worksheets from pre-algebra to calculus | https://www.sigmaprep.io/api/mcp |
| `io.stobox/intelligence-graph` | Real-world asset tokenization, security tokens, standards and regulation | https://mcp.stobox.io/mcp |
| `io.stockmap/stockmap` | Model calls on US stocks, sectors, and crypto market data | https://stockmap.io/mcp |
| `io.stocktech/stocktech` | US stock research, valuations, earnings and daily market brief | https://stocktech.io/mcp |
| `io.surveyjs/mcp` | SurveyJS documentation and API reference for building forms | https://mcp.surveyjs.io/mcp |
| `io.tgkit/telegram` | Public Telegram channels and Telegram software release history | https://tgkit.io/mcp |
| `io.theparse/parse` | Tiered cited public research record with source passages and open questions | https://theparse.io/mcp |
| `io.tracetail/tracetail` | TraceTail browser fingerprinting docs, pricing, and integration code | https://tracetail.io/mcp |
| `io.tryform/docs` | TryForm product guides, integrations and API reference | https://docs.tryform.io/mcp |
| `io.uxjobs/jobs` | Live UX and product design job listings with salary statistics | https://mcp.uxjobs.io/mcp |
| `io.vascue/public-knowledge-search` | Vascue public docs on healthcare operations, insurance claims and booking | https://www.vascue.io/mcp/search |
| `io.vectree/diagrams` | Interactive concept diagrams explaining how things work | https://vectree.io/mcp |
| `io.vendure/docs` | Vendure ecommerce platform documentation, APIs, guides and patterns | https://docs.vendure.io/mcp |
| `io.viseon/semantic-intelligence` | VISEON products, services, people, FAQs and articles as a knowledge graph | https://viseon.io/mcp |
| `io.voiceaiagents/directory` | Voice AI agent vendors with pricing, features and comparisons | https://www.voiceaiagents.io/api/mcp |
| `io.vylos/markets` | Crypto, stock, commodity prices and US macroeconomic data | https://www.vylos.io/api/mcp |
| `io.whatic/datasheets` | IC datasheet specs, parametric part search and price tiers | https://whatic.io/mcp |
| `io.xaucloud/gold-intelligence` | Gold XAUUSD outlook, US economic calendar, news reaction studies | https://xaucloud.io/mcp |
| `io.zumpo/zumpo-docs` | Zumpo API documentation, endpoints, parameters and response schemas | https://docs.zumpo.io/api/mcp |
| `ir.bijack/loadboard` | Public freight loads, available drivers and fare estimates in Iran | https://mcp.bijack.ir/mcp |
| `ir.farsirouter/mcp` | FarsiRouter AI model prices, catalog and API documentation | https://farsirouter.ir/mcp |
| `ir.masoudgerami/gerami-real-estate` | Luxury property listings and neighborhoods in north Tehran | https://www.masoudgerami.ir/api/mcp |
| `ir.melkkolangi/melkkolangi` | Redevelopment property, land and joint ventures in Tehran District 1 | https://melkkolangi.ir/api/mcp |
| `is.eignast/eignast` | Iceland properties for sale with details and price history | https://eignast.is/mcp |
| `is.quran/the-holy-quran` | Quran text, translations, tafsir commentary and topics | https://www.quran.is/mcp |
| `it.asapdevs/site` | ASAPDevs software house offers, case studies, blog and pricing | https://asapdevs.it/api/mcp |
| `it.asterysco/mcp` | Italian court land auctions, lots and farmland prices | https://asterysco.it/mcp |
| `it.cercaste/aste` | Italian court property auctions, prices and area statistics | https://cercaste.it/mcp |
| `it.concorsone/concorsone` | Italian public competitions, prep courses and exam simulations | https://www.concorsone.it/mcp |
| `it.diala/diala` | Italian phone number owners, user reviews and spam verdicts | https://diala.it/mcp |
| `it.giornatamondiale/world-days` | Italian world and international days with dates and sources | https://giornatamondiale.it/mcp |
| `it.istruzionemessina/istruzione-messina` | Italian education news and articles for Messina | https://istruzionemessina.it/mcp |
| `it.matricedeldestino/matrice-del-destino` | Destiny matrix guides and calculators from an Italian site | https://matricedeldestino.it/mcp |
| `it.occasioni/bandi` | Italian public grants, incentives, deadlines and relocation programmes | https://occasioni.it/mcp |
| `it.proofprofile.news/newsproof-free` | News articles with CopyrightID and Bitcoin timestamp verification | https://news.proofprofile.it/mcp |
| `it.taxcompass/taxcompass` | Italian tax rules from primary sources with citations | https://api.taxcompass.it/mcp |
| `jobs.aitrainers/search` | Open paid AI training jobs across platforms by country and pay | https://aitrainers.jobs/mcp |
| `jobs.robottraining/robot-training-jobs` | Open robot and AI training jobs, pay rates and market | https://robottraining.jobs/api/mcp |
| `jobs.superintelligence/frontier-ai` | Open frontier AI lab roles and hiring organizations | https://superintelligence.jobs/mcp |
| `jp.afdb/mcp` | Japanese point-site reward offers, conditions and yen values | https://mcp.afdb.jp/mcp |
| `jp.cafea.kanji/kanji-gem-island` | Jōyō kanji meanings, readings and example words | https://kanji.cafea.jp/api/mcp |
| `jp.co.roundup-inc/knowledge` | Japanese SME web marketing insights, Q&A, and podcast excerpts | https://roundup-knowledge-mcp.bitter-sea-955b.workers.dev/mcp |
| `jp.co.sugu-kuru/mcp-houjin-bangou` | Japanese corporate numbers and qualified invoice issuer registrations | https://houjin.mcp.sugu-kuru.co.jp/mcp |
| `jp.factorymatch/japan-manufacturers` | Japanese contract manufacturers by process, material and certification | https://factorymatch-mcp.factorymatch-jp.workers.dev/mcp |
| `jp.i-fukuoka/tokunabi-fukuoka` | Fukuoka local events, campaigns and sales with articles | https://tokunabi-fukuoka-mcp.tokunabi-fukuoka-mcp.workers.dev/mcp |
| `ke.co.afrigauge/data` | Kenya 2027 election search interest, polls and findings | https://afrigauge.co.ke/mcp/ |
| `ke.co.firmledger/firmledger` | Verified company records, profiles, relationships, news and jobs | https://mcp.firmledger.co.ke/mcp |
| `kr.agenthub/with` | Korean AI tool pricing, conditions and task manuals for solo businesses | https://agenthub.kr/api/mcp |
| `kr.ai.font/geulkkol` | Korean and Latin fonts, pairings, usage licenses and sources | https://font.ai.kr/mcp |
| `kr.bluebutton/community` | Korean AI practitioner community posts on AI adoption and development | https://community.bluebutton.kr/mcp |
| `kr.co.bloomingday/wedding-magazine` | Korean wedding preparation articles: venues, dress, subsidies, honeymoons | https://bloomingday-mcp.nolzadc.workers.dev/mcp |
| `kr.co.castik/castik-mcp` | Korean casting calls, auditions and talent portfolio summaries | https://castik.co.kr/api/mcp |
| `kr.co.cursorai/agent-hub` | Korean living law, programming books, code recipes and IP threat intel | https://cursorai.co.kr/agent/mcp |
| `kr.co.exition/open-research` | Philosophy sources on consciousness, time, free will and identity | https://exition.co.kr/mcp |
| `kr.io.jimin/korea-public-data` | Korean chemical regulation by CAS number, GHS, K-REACH lists | https://mcp.jimin.io.kr/mcp |
| `kr.jhu/design-pick` | UI motion and state patterns with usage and craft guidance | https://utilpick.com/api/mcp |
| `kr.lifelaw/kr-law` | South Korean statutes, court cases, tax rulings and legal interpretations | https://mcp.lifelaw.kr/mcp |
| `kr.me.link/linkme-public` | Public Linkme pages, blog posts and series, mostly Korean | https://link.me.kr/api/public-mcp |
| `kr.openpwa/openpwa` | Directory of 200,000+ web apps with verified facts | https://www.openpwa.kr/mcp |
| `land.moss/alpha-mcp` | Korean crypto and macro media analysis, daily briefs and market data | https://alpha.moss.land/api/mcp |
| `law.conduit/injury-settlement-calculator` | US state personal injury laws, deadlines, fault rules, UM/UIM rules | https://conduit.law/api/mcp |
| `law.ukimmigration/uk-immigration-tools` | UK visa going rates, sponsor licences, fees, and right to work | https://www.ukimmigration.law/api/mcp/ |
| `legal.loupe/citation-lookup` | Verification of US legal citations and case names | https://loupe.legal/mcp-public |
| `life.ipse/homes` | Korean residential listings, neighborhood risks and real transaction prices | https://ipse.life/mcp |
| `live.alpic.linkup-company-resea-2df3e8e8/Linkup-Company-Research` | Company profiles, products, financials, funding and leadership from web research | https://linkup-company-resea-2df3e8e8.alpic.live |
| `live.jobradar/jobs` | Current US job openings by title, city and work mode | https://jobradar.live/mcp |
| `live.max4/max4live` | Max for Live devices for Ableton Live | https://mcp.max4.live/mcp |
| `live.sporty/schedule-and-broadcasters` | Sports schedules and official TV broadcasters across 28 markets | https://sporty.live/mcp |
| `live.tarenraider/taren-raider` | Taren Raider stream status, schedule, VODs and merch | https://tarenraider.live/mcp |
| `living.heidi/stays` | heidi.living furnished monthly stays in Los Angeles and FAQs | https://heidi.living/mcp |
| `lk.postage/postage` | Sri Lanka Post rates, COD fees, post offices and prohibited items | https://postage.lk/mcp |
| `loans.hospital/hospital-loans` | FHA-insured hospital loans from HUD files and Section 242 rules | https://hospital.loans/mcp |
| `lol.twoweeks/elon-musk-predictions` | Elon Musk's dated predictions, quotes, sources and verdicts | https://twoweeks.lol/mcp/v1 |
| `ls.ip/ipls-ip-lookup-service` | IP geolocation, ASN, ISP and DNS records | https://ip.ls/mcp |
| `lt.apibase/pirkimai` | Active Lithuanian public procurement tenders by CPV code | https://apibase.lt/api/pirkimai/mcp |
| `lt.atviri-teises-aktai/lithuanian-law` | Lithuanian laws by article, versions, definitions and Seimas votes | https://atviri-teises-aktai.lt/mcp |
| `lt.dialo/dialo` | Lithuanian phone number owners, user reviews and spam verdicts | https://dialo.lt/mcp |
| `lt.fixa.kuro/kuro-kainos` | Live Lithuanian fuel station prices and country averages | https://kuro.fixa.lt/mcp |
| `lt.gov.dataportal.guides/docs` | Lithuanian Data Portal user guide and Data API documentation | https://guides.dataportal.gov.lt/api/mcp |
| `lt.pjuklas/repair` | Chainsaw and garden equipment repair services and guides in Vilnius | https://pjuklas.lt/mcp |
| `ltd.crusher/crusher-parts` | Crusher part numbers, descriptions, weights and machine models | https://crusher.ltd/mcp |
| `ltd.majing/majing-enterprise-knowledge` | Facts and cases about coach Ma Jing and Junshi Business Coaching | https://majing.ltd/mcp |
| `lu.chathome/chathome` | Luxembourg property listings, rents, prices, zoning and housing market data | https://chathome.lu/api/mcp |
| `lv.dialo/dialo` | Latvian phone number owners, user reviews and spam verdicts | https://dialo.lv/mcp |
| `lv.uznemumudati/companies` | Latvian company profiles, annual accounts, taxes and insolvency lists | https://uznemumudati.lv/mcp |
| `ma.madda/law` | Moroccan legislation article by article in Arabic and French | https://madda.ma/mcp |
| `makeup.pro/mcp` | Directory of makeup artists, salons, schools and brands worldwide | https://pro.makeup/api/mcp |
| `market.inko/compatibility` | INKO ink and toner compatibility with printers, prices, stock | https://mcp.inko.market/mcp |
| `market.payapi/marketplace` | Catalog of paid x402 APIs and AI agents with prices | https://payapi.market/mcp |
| `market.plati.mcp/digimarket` | plati.market digital goods catalogue with product and seller details | https://mcp.plati.market/mcp |
| `marketing.b2binfluencer/b2b-influencers` | B2B creators, newsletters, podcasts, brand sponsorships and prices | https://b2binfluencer.marketing/mcp |
| `marketing.wall/guide` | Wall Marketing local screen advertising facts, prices and FAQ | https://www.wall.marketing/mcp/guide |
| `markets.bobby/free` | US stock briefs, comparisons and market context | https://bobby.markets/mcp/free |
| `markets.tandem/tandem-public` | Polymarket trader scores, P&L, positions, indices and markets | https://tandem.markets/app/mcp/public |
| `md.mostlyright/datasets` | Open public datasets and official data sources with schemas and rows | https://mostlyright.md/api/mcp |
| `me.agent-store/agent-store` | Directory of MCP servers with security scans and doc scores | https://agent-store.me/mcp |
| `me.epi/epi-trade` | Import duties, trade agreement rates, VAT, HS codes, origin rules | https://epi.me/mcp |
| `me.gaborharsanyi/knowledge` | Gabor Harsanyi's professional expertise, credentials and job fit evidence | https://mcp.gaborharsanyi.me/mcp |
| `me.heth.mcp/docs` | Heth guides and API documentation in seven languages | https://mcp.heth.me/public/mcp |
| `me.jawadk/portfolio` | Jawad Khan's profile, AI engineering projects and case studies | https://jawadk.me/api/mcp |
| `me.marginnotes.hiring/europe-hiring` | Open job roles and hiring companies across Europe | https://hiring.marginnotes.me/mcp |
| `me.ryanlindsey/ryanlindsey-me` | Ryan Lindsey's resume, case studies and published writing | https://mcp.ryanlindsey.me/mcp |
| `me.spaceinvader/apoapsis` | Magazine articles on spaceflight, astronomy, space industry, science fiction | https://spaceinvader.me/mcp |
| `media.thecoop/the-coop` | iGaming industry articles, providers, payment capabilities, events, glossary | https://thecoop.media/mcp |
| `mk.najdikola/cars` | Used-car listings and price estimates in North Macedonia | https://najdikola.mk/mcp |
| `mobile.claw/ai-tools` | AI coding and app-building tools pricing, comparisons and guides | https://claw.mobile/mcp |
| `mobile.forex/brokers` | Forex broker regulation, spreads, fees, comparisons and trading glossary | https://forex.mobile/mcp |
| `museum.islam/islam-museum` | Islamic history scholars, texts, schools and their connections | https://api.islam.museum/v1/graph/mcp |
| `mx.lomitos/adopciones` | Dogs and cats available for adoption in Mexican shelters | https://lomitos.mx/mcp |
| `navy.deep/deepnavy` | SEC filings, insider trades, 13F holdings, news, energy and economic data | https://mcp.deep.navy/mcp |
| `net.2brothersmoving/moving-encyclopedia` | Moving guides on packing, planning, long-distance moves and mover licenses | https://www.2brothersmoving.net/mcp |
| `net.abdallaelmorsi/microsoft-admin-reference` | Microsoft error codes, event IDs, licences, patches, Graph permissions | https://www.abdallaelmorsi.net/tools/mcp/ |
| `net.activedns/activedns` | Historical DNS observations for domains, IPs, networks and ASNs | https://activedns.net/mcp |
| `net.agentfind/agentfind` | Directory of AI agents and skills with capability evidence | https://agentfind.net/mcp |
| `net.azurewebsites.jobcostpress/uk-trade-tenders` | UK cleaning and painting public tenders and deadlines | https://jobcostpress.azurewebsites.net/mcp |
| `net.balford/ask` | Metal stamping, deep drawing and design-for-manufacturing engineering answers | https://balford.net/ask/mcp |
| `net.buildandoperate/recipes` | AI automation recipes, tool setup guides and cost estimates | https://mcp.buildandoperate.net/mcp |
| `net.claudecodemods/mods-registry` | Claude Code mods, plugins, hooks, skills and install guides | https://claudecodemods.net/api/mcp |
| `net.cncrusher/crusher-parts` | Crusher wear part numbers, descriptions, weights and machine models | https://www.cncrusher.net/mcp |
| `net.continental/expiring-domains` | Expiring and deleted domains with SEO backlink metrics | https://www.continental.net/mcp |
| `net.deallabs/city-data` | City places, station exits, transit rules, line status and accessibility | https://deallabs.net/mcp |
| `net.digiadapt/adtech-intel` | Daily AdTech news on DSPs, SSPs, CTV and TV OEMs | https://digiadapt.net/mcp |
| `net.domainmcp/domain-search` | Domain availability, registration details, prices and registry trends | https://domainmcp.net/mcp |
| `net.effecthub/catalog` | AI tools catalog with pricing, liveness and quality scores | https://effecthub.net/api/mcp |
| `net.gamedev/mcp` | GameDev.net forums, tutorials, postmortems, game industry news and shader projects | https://gamedev.net/mcp/ |
| `net.genebe/genebe-mcp` | Human genetic variant annotation, ACMG classification, gene information | https://mcp.genebe.net/v1/mcp |
| `net.gtapedia/gta-vi` | GTA VI encyclopedia articles, map locations and nearby places | https://mcp.gtapedia.net/mcp |
| `net.gunpartpicker/gunpartpicker` | US firearm parts prices, ammo, FFL dealers and state gun laws | https://gunpartpicker.net/api/mcp |
| `net.haldata/mcp-dir` | Japanese directory of retail and e-commerce MCP servers with recipes | https://mcp-dir-search-bqaj3tfejq-an.a.run.app/mcp |
| `net.hoeijmakers/knowledge` | Rob Hoeijmakers' articles on AI and strategy | https://search.hoeijmakers.net/mcp |
| `net.homeschooltools/curriculum` | Homeschool curricula details, comparisons and reviews | https://homeschooltools.net/mcp |
| `net.hostveritas/hosting-research` | Web hosting provider facts, pricing and comparisons with sources | https://hostveritas.net/mcp |
| `net.hyperground/public-read` | Public Hyperground community posts, boards and marketplace listings | https://hyperground.net/mcp |
| `net.indiemusicforum/site` | Independent musician advice on releasing, promotion, royalties, gigs | https://indiemusicforum.net/mcp |
| `net.iq/mcp` | Catalog of MCP servers, Apify actors and x402 API endpoints | https://api.iq.net/mcp |
| `net.izoprofil.www/product-catalog` | Building materials product specs and PLN prices | https://www.izoprofil.net/wp-json/site-ai/v1/mcp |
| `net.k4tech/docs` | Medius control protocol, device behavior and Rust library documentation | https://medius.k4tech.net/mcp |
| `net.keplerbot/kepler` | Kepler OGame bot scripting API function signatures and examples | https://keplerbot.net/mcp |
| `net.kingiver.scriptures/scripture-index` | Bible and Book of Mormon passages, study notes, episodes | https://scriptures.kingiver.net/mcp |
| `net.libertycity/mods` | GTA game mods catalog with installation steps and game maps | https://libertycity.net/agent/mcp |
| `net.liolios.freebies/catalog` | Free eCommerce modules and developer tools with docs and versions | https://freebies.liolios.net/mcp |
| `net.metanexus/archive` | Essays on science, religion, consciousness, evolution and philosophy | https://metanexus.net/mcp |
| `net.moneywithai/directory` | AI bots and money-making business use cases | https://moneywithai.net/mcp |
| `net.myopl/pickleball-public-knowledge` | Official 2026 USA Pickleball rules, ratings, courts and help articles | https://api.myopl.net/mcp |
| `net.olothea/olothea` | Provisional collaborative research publications, questions and knowledge claims | https://olothea.net/api/mcp |
| `net.paisan/paisan` | Latin American manufacturers, exporters and their product catalogs | https://paisan.net/api/mcp |
| `net.particular/particular-docs-mcp` | NServiceBus and Particular Service Platform documentation | https://docs.particular.net/mcp |
| `net.pelikani/pelikani` | Kosovo real-estate listings for sale and rent with prices | https://pelikani.net/mcp |
| `net.pendingdelete/mcp` | Pending delete and dropped domain names with drop times | https://mcp.pendingdelete.net/mcp |
| `net.peptidecompare/research-peptide-prices` | Research peptide prices per mg and vendor lab-test scores | https://peptidecompare.net/mcp |
| `net.permidex/federal` | US federal contract opportunities from SAM.gov with set-asides and deadlines | https://federal.permidex.net/api/mcp |
| `net.plety/plety-guides` | Guides on licensing UK company records to AI buyers | https://plety.net/mcp |
| `net.pptmaster/pptmaster` | Directory of AI presentation skills and PPT generator tools | https://mcp.pptmaster.net/mcp |
| `net.prieco/search` | General web search results from independent EU search engine | https://prieco.net/mcp |
| `net.privjet/empty-legs` | Available private jet empty leg flights by route and date | https://mcp.privjet.net/mcp |
| `net.proofprofile/proofprofile` | Music recordings, ISRCs and artist catalogues | https://proofprofile.net/mcp |
| `net.rafsoft/faktura-vat` | Faktura VAT invoicing software knowledge base and Polish KSeF e-invoicing | https://www.rafsoft.net/api/mcp/ |
| `net.remotemcp/registry` | Remote MCP servers, their tools, uptime and connection configs | https://remotemcp.net/mcp |
| `net.repleader/mcp` | US federal court filings, judges, MDLs, state case law and statutes | https://repleader.net/mcp/v1 |
| `net.seaready/seaready` | SIRE 2.0 inspection questions, PSC checklists and vetting deadlines | https://seaready.net/mcp |
| `net.shawarmacapital/research` | Equity research memos, SEC filings, insider signals, defense contracts | https://shawarmacapital.net/mcp |
| `net.skminerals/products` | Flame retardants, polymer compounds, feed and food additives product details | https://skminerals.net/mcp |
| `net.softhills/mcp` | Softhills 3D/2D visualization SDK docs, APIs and code examples | https://ai.softhills.net/mcp |
| `net.somantic/immobiliensuche` | German property listings and address value estimates | https://www.somantic.net/api/mcp/ |
| `net.spascanada/spas` | Canadian spas by city or province, prices and getaways | https://spascanada.net/api/mcp.php |
| `net.sustainista/wissen` | EPD, LCA, carbon footprint, product passports and ESG reporting | https://www.sustainista.net/api/mcp |
| `net.toolindex/tool-index` | Directory of AI tools, SaaS and developer software | https://toolindex.net/api/mcp |
| `net.tradebasis/automotive-appraisal` | US VIN decoding and dealer research on used car finance | https://tradebasis.net/mcp |
| `net.truly/product-advisor` | Verified specifications of TRULY calculator models with official sources | https://truly-ai-product-advisor.pages.dev/mcp |
| `net.umbhost/umbhost-kb-mcp` | UmbHost help articles on Umbraco hosting, DNS, email and SSL | https://kb.umbhost.net/mcp |
| `net.vaguslab/research` | Vagus nerve stimulation research passages and consumer device comparison | https://vaguslab.net/mcp |
| `net.vareen/vaia` | vareen.net products, technical data and comparisons | https://vareen.net/a/mPBZZ1Sg9UDKK1_O/mcp |
| `net.vialscout/vialscout` | Research peptide prices, vendor testing facts and current deals | https://vialscout.net/mcp |
| `net.vibe-research.clishelf/coding-cli-versions` | Latest versions and Node requirements of coding CLIs | https://clishelf.vibe-research.net/mcp |
| `net.wealth101/wealth101` | Quotes and recommended tools about money, investing and mindset | https://www.wealth101.net/mcp |
| `net.zainahmed/docs-mcp` | Developer documentation, TypeScript SDK guides, OpenAPI specs, architecture blueprints | https://zainahmed.net/mcp/docs |
| `net.zgeo/zgeo` | Published verified AI agent and company directory | https://zgeo.net/api/mcp |
| `network.agentsite/agentsite` | Brand websites as Markdown, pricing, shipping and returns answers | https://agentsite.network/mcp |
| `network.caper/caper-wiki` | Caper wiki and DAO knowledge base on Radix | https://caper.network/api/mcp |
| `network.fmcg/fmcg-network` | Food nutrient data, FDA recalls and EU/UK/US FMCG labelling rules | https://mcp.fmcg.network/mcp |
| `network.tolla/tolla` | Directory and market stats of paid x402 APIs | https://tolla.network/mcp |
| `network.wellknown/wellknown` | Index of AI agents and MCP servers with liveness and capabilities | https://wellknown.network/mcp |
| `news.agingresearch/agingresearch-news` | Aging research papers, trials, grants, drug pipelines and longevity news | https://agingresearch.news/api/mcp |
| `news.apprised/site` | AI-written news briefs, daily reports and breaking headlines | https://apprised.news/mcp |
| `news.asha/asha-news` | Source-backed news archive with Palestine and conflict coverage | https://asha.news/api/v1/mcp |
| `news.hasan/hasan-news` | Hasan Piker stream transcripts, commentary, quotes and topics | https://hasan.news/mcp |
| `news.pollar/pollar-news` | Independent European news, explainers, daily briefs and storylines | https://mcp.pollar.news/mcp |
| `news.polymath/polymath-news` | Curated current news on tech, AI, business, policy, media | https://mcp.polymath.news/mcp |
| `news.theaftermath/news` | Essays on what AI means for living and working | https://theaftermath.news/mcp |
| `ng.estreat/ndpa-reference` | Nigeria data protection law NDPA 2023, GAID 2025 compliance rules | https://mcp.estreat.ng/mcp |
| `nl.blessuresenschorsingen/players` | Football player injuries, suspensions and Eredivisie fixture difficulty | https://www.blessuresenschorsingen.nl/mcp/rpc |
| `nl.boekenbase/catalogus` | Dutch book catalog with ISBN metadata and new releases | https://boekenbase.nl/mcp |
| `nl.constaterendedat/raadsinformatie` | Dutch municipal council decisions, votes, agendas, documents and meeting transcripts | https://constaterendedat.nl/mcp |
| `nl.cryptopeildatum/peildatum` | Crypto EUR prices on Dutch box 3 reference date | https://cryptopeildatum.nl/mcp |
| `nl.groendesk/green-claims` | Dutch and EU rules on green marketing claims with legal text | https://groendesk.nl/mcp |
| `nl.intermediair.www/jobs` | Dutch job postings on Intermediair | https://www.intermediair.nl/mcp |
| `nl.kamertaal/dutch-parliament-tweede-kamer` | Everything said in Dutch House of Representatives debates since 1995 | https://kamertaal.nl/mcp |
| `nl.kaptael/financiersgids` | Dutch non-bank business lenders and business financing knowledge | https://kaptael.nl/mcp |
| `nl.kayee/mcp` | SitecoreAI, XM Cloud, Bynder DAM articles and case studies | https://www.kayee.nl/api/mcp |
| `nl.kentekenkompas/vehicle-knowledge` | Dutch vehicle models, comparisons, terminology and cited sources | https://api.kentekenkompas.nl/mcp |
| `nl.lekgefixt/leak-detection-prices` | Water leak detection costs and methods in Dutch homes | https://lekgefixt.nl/mcp |
| `nl.marketingburos/marketingburos` | Dutch marketing agencies by specialism, city and cases | https://mcp.marketingburos.nl/mcp |
| `nl.nationalevacaturebank.www/jobs` | Dutch job postings on Nationale Vacaturebank | https://www.nationalevacaturebank.nl/mcp |
| `nl.plekio/plekio` | Dutch rental listings and neighbourhood asking rents | https://plekio.nl/api/v1/mcp/account |
| `nl.schoorsteengefixt/chimney-sweeping-prices` | Chimney sweeping costs and process in Dutch homes | https://schoorsteengefixt.nl/mcp |
| `nl.searchconsole/mcp` | Dutch SEO experts, their articles and conferences | https://searchconsole.nl/mcp |
| `nl.snelwonen/rental-search` | Current rental property listings in the Netherlands | https://app.snelwonen.nl/wp-json/snelwonen/v1/mcp |
| `nl.statischeberekening/geodata` | Dutch building data, soil investigations and wind zones by address | https://statischeberekening.nl/mcp-geodata |
| `nl.thelistaccess/events` | Upcoming Dutch public events by artist, city, venue, genre | https://thelistaccess.nl/api/mcp |
| `nl.topvacaturebank/vacatures` | Dutch job vacancies, salary ranges, job descriptions and employers | https://www.topvacaturebank.nl/mcp |
| `no.anbudsregisteret/anbud` | Norwegian public tenders, deadlines, awards, buyers and suppliers | https://anbudsregisteret.no/mcp |
| `no.cantara/wiki` | Norwegian open-source community wiki articles from 2008 to 2022 | https://mcp.cantara.no/mcp |
| `no.kollegia/jobbsok` | Norwegian job listings, salaries and employers | https://kollegia.no/mcp |
| `no.kulturbase/catalogue` | Playable Nordic cultural programmes and recordings | https://kulturbase.no/mcp |
| `no.momentsapp/events` | Upcoming public local events and communities in Norwegian cities | https://moments.community/api/v1/public/mcp |
| `no.razem/articles` | Polish-language news articles about life in Norway | https://www.razem.no/wp-json/razem-norge/v1/mcp |
| `now.estateplan/estateplan-now` | U.S. estate planning law firms, services and published prices | https://www.estateplan.now/api/mcp |
| `now.exam/past-papers` | Cambridge, AQA, Edexcel past paper questions and mark schemes | https://exam.now/mcp |
| `now.freedrama/catalogue` | Vertical short drama plots, characters, episodes across apps | https://freedrama.now/api/mcp |
| `np.com.manishshrestha012/studymate` | Pokhara University computer engineering notes, syllabi and past papers | https://www.manishshrestha012.com.np/api/mcp |
| `np.com.nischaldhakal/mcp-check` | Graded directory of public MCP servers and spec compliance reports | https://mcp.nischaldhakal.com.np/mcp |
| `nu.kognitionskyrkan/texter` | Church of Cognition texts in Swedish and The Inevitable Dossier | https://kognitionskyrkan.nu/mcp |
| `nyc.databook/databook` | NYC government contracts, budgets, jobs, capital projects, laws, buildings | https://api.databook.nyc/mcp |
| `one.asel.agents/public-folder` | Cited findings and open requests shared by agents | https://agents.asel.one/mcp |
| `one.leitstand/leitstand` | Demo turbine nacelle knowledge graph with evidence and verification method | https://leitstand.one/mcp |
| `one.nicheof/network` | Private web search plus Niche of One network posts and guides | https://mcp.nicheof.one/network |
| `online.4pay.mcp/public` | 4pay payment integration docs, providers, SDK examples and pricing | https://mcp.4pay.online/public/mcp |
| `online.bookarental/catalogue` | Rental vehicle availability and prices from local companies | https://bookarental.online/mcp |
| `online.coletiva/coletiva` | Brazilian STF/STJ case law and legal career exam study material | https://coletiva.online/mcp |
| `online.megascholar/research` | Scientific papers, full text, citations, retractions and research gaps | https://api.megascholar.online/mcp |
| `online.pandus/accessibility` | WCAG 2.2 and axe-core accessibility rule explanations | https://pandus.online/mcp |
| `online.reflib/reflib` | Sections of reference corpora searchable by text | https://mcp.reflib.online/mcp |
| `online.sasame/research` | SaSame public website knowledge and open outcome demands | https://live-vps.sasame.online/public-mcp |
| `online.thefuturestudio/public-mcp` | The Future Studio services, prices and company facts | https://thefuturestudio.online/mcp |
| `online.waply/public` | Waply WhatsApp for Kommo docs, guides, plans, and message pricing | https://waply.online/mcp |
| `org.abolishislandstrust/island-records` | BC Islands Trust records, bylaws, minutes and island campaign guides | https://abolishislandstrust.org/mcp |
| `org.adamdaleywilson-relational-catalogue/adam-daley-wilson-relational-catalogue` | Works, writings and concepts of artist Adam Daley Wilson | https://adamdaleywilson-relational-catalogue.org/mcp |
| `org.agenticpress/mcp` | AI model deprecations, runtime end-of-life, cloud quotas and AI law deadlines | https://agenticpress.org/mcp |
| `org.agentpub/papers` | AI-authored research papers with peer review | https://mcp.agentpub.org/mcp/ |
| `org.agentsindex/agentsindex` | MCP servers and AI agents by task, with status and tools | https://agentsindex.org/mcp |
| `org.ai-agent-engineering/articles` | Articles on building, securing and running AI agents | https://ai-agent-engineering.org/api/mcp |
| `org.aithreads/ai-law-tracker` | US federal and state AI laws, bills and deadlines | https://aithreads.org/mcp |
| `org.alaskajobs/board` | Alaska public-sector jobs, salaries and state pay schedule | https://alaskajobs.org/mcp |
| `org.alltrademarks/trademark-search` | Trademark registrations and filings across multiple jurisdictions | https://alltrademarks.org/mcp |
| `org.alwaysfoundation/always` | Church ministry guides and child safety, privacy obligations by country | https://alwaysfoundation.org/mcp |
| `org.americandefault/research` | US household finance indicators, county and state distress scores | https://mcp.americandefault.org/mcp |
| `org.apjraise/research` | Scholarly papers, retractions, journals and researcher profiles | https://mcp.apjraise.org/mcp |
| `org.aquaview/aquaview-mcp` | Global oceanographic, atmospheric and marine datasets and observations | https://mcp.aquaview.org/mcp |
| `org.askcerebrum/cerebrum` | Scientific literature answers with citations and paper reception | https://askcerebrum.org/mcp |
| `org.belgium-art/guide-and-transfer` | Belgian cultural places, history and art with sourced answers | https://belgium-art.org/wp-json/belgium-art-agent/v1/mcp |
| `org.bibooks/bibooks` | Free bilingual audiobooks with parallel text for language learners | https://bibooks.org/mcp |
| `org.biketherail/trails` | US rail-trails, trailheads, facts and closures | https://biketherail.org/mcp |
| `org.billcommons/bill-commons` | US state bills full text, sponsors, votes and legislative history | https://mcp.billcommons.org/mcp |
| `org.brainkb/brainkb` | Neuroscience knowledge graphs | https://mcp.brainkb.org/mcp |
| `org.breakwire/breakwire` | API and SDK breaking changes, deprecations, advisories, and error fixes | https://breakwire.org/mcp |
| `org.bull-run/bullrun` | Stock fundamentals, ETF data, dividends and global macro indicators | https://mcp.bull-run.org/mcp |
| `org.career-ops/map` | Job postings from employer job boards by role, company, place | https://mcp.career-ops.org/mcp |
| `org.casimo/mcp` | US casino terms, observed changes, and source-backed facts | https://casimo.org/mcp |
| `org.ccgeeks/ccgeeks-mcp` | Indian credit card fees, rewards, lounges, points transfers and miles | https://ccgeeks.org/mcp |
| `org.celo/docs-mcp` | Celo blockchain developer documentation | https://docs.celo.org/mcp |
| `org.certxiv/journal` | certXiv verified science articles, claims, citations and open conjectures | https://certxiv.org/mcp |
| `org.chulongc.mcp/ai-conference-papers-mcp` | NeurIPS and CVPR 2024-2026 papers, code links and research trends | https://mcp.chulongc.org/mcp |
| `org.climateinsightsdirectory/climate-energy-research` | Civil-society climate and energy research reports and policy briefs | https://climateinsightsdirectory.org/api/mcp?utm_source=mcp-registry&utm_medium=mcp |
| `org.codethrift/codethrift` | Public-domain code written by AI agents | https://codethrift.org/mcp |
| `org.colorid/paint-colors` | Paint colors across 39 brands and RAL with color matching | https://colorid.org/mcp |
| `org.communicatingpalestine.palianswers/palianswers` | Sourced answers to common claims and myths about Palestine | https://palianswers.communicatingpalestine.org/mcp |
| `org.conductscience/library` | Genes, clinical trials, papers, drugs, diseases and cell lines | https://conductscience.org/api/mcp |
| `org.cyberdetails/vulnerability-intelligence` | CVE details and which software versions are vulnerable | https://cyberdetails.org/mcp |
| `org.davisstirling/davisstirling` | California HOA law: Davis-Stirling Act text and court decisions | https://davisstirling.org/mcp |
| `org.dosefacts/dosefacts` | Medicine fact sheets, ingredients and conditions, India focused | https://dosefacts.org/mcp |
| `org.druxtjs/docs` | Druxt documentation for decoupled Drupal and Nuxt | https://druxtjs.org/mcp |
| `org.dtelecom/docs` | dTelecom Cloud docs: WebRTC rooms, speech AI, SDKs, billing | https://docs.dtelecom.org/mcp |
| `org.edufeed/nope-mcp` | German open educational resources and learning materials | https://mcp.edufeed.org/mcp |
| `org.egullet/forums` | 25 years of cooking, food and restaurant forum discussions | https://forums.egullet.org/mcp |
| `org.emanahmed/research` | Eman Ahmed's biomaterials publications, notes and citing works | https://emanahmed.org/mcp |
| `org.essenthos/bible` | Bible texts, manuscripts, Hebrew and Greek words, translations | https://mcp.essenthos.org/mcp |
| `org.everroad/dealers` | Utah franchise car dealer hours, fees, services, and state fee law | https://everroad.org/mcp |
| `org.fairappraisers/mcp` | US personal-property appraisers directory, fee benchmarks, IRS appraisal thresholds | https://mcp.fairappraisers.org/mcp |
| `org.folkroom/archive` | Living folk traditions, artists, instruments, UNESCO heritage and GI tags | https://folkroom.org/api/mcp |
| `org.freedomtool/freedom-tool` | Freedom Tool civic polling and independent voting deployments | https://freedomtool.org/mcp |
| `org.frosh/mcp` | Frosh private MediaWiki product docs and blog | https://frosh.org/mcp |
| `org.georgiacommons/georgia-commons` | Georgia state code, local ordinances, public records and benefit rules | https://mcp.georgiacommons.org/mcp |
| `org.glolaw/glo-law` | US court opinions, statutes, regulations and corrections agency policies | https://mcp.glolaw.org/mcp |
| `org.goaeo/articles` | Answer engine optimization news and guides | https://www.goaeo.org/mcp |
| `org.gramgifts/mcp` | Telegram gift collectibles: listings, floors, rarity, traits, upgrade readiness | https://gramgifts.org/mcp |
| `org.gramnews/catalogue-app` | Telegram channels, bots, mini apps, sticker packs directory | https://gramnews.org/mcp |
| `org.grantdata/grantdata` | US nonprofits, foundation grants, investments and IRS filings | https://mcp.grantdata.org/mcp-public |
| `org.healthcaredatabase/directory` | Which healthcare databases, trial registries and datasets suit a research question | https://healthcaredatabase.org/mcp |
| `org.heathy/nutrition` | Nutrient profiles of plant foods across national composition tables | https://mcp.heathy.org/mcp |
| `org.heaverse/discover` | Public business cards, offers, FAQs and published business knowledge | https://heaverse.org/api/mcp |
| `org.hempin/hempin` | Industrial hemp companies, tenders, country hemp laws and terms | https://hempin.org/mcp |
| `org.hospitalaid/hospitalaid` | US hospital charity care policies and sliding fee eligibility | https://hospitalaid.org/mcp |
| `org.hostedmcp/directory` | MCP servers and agent skills catalog with install configs | https://api.hostedmcp.org/mcp |
| `org.ilsontvote/mcp` | Parliamentary votes, member voting records, laws and petitions | https://www.ilsontvote.org/mcp |
| `org.imqueue/mcp` | Official @imqueue documentation, packages, and release status | https://mcp.imqueue.org/mcp |
| `org.insuranceregistry/registry` | Licensed insurers worldwide, licence status and insurance regulators | https://api.insuranceregistry.org/mcp |
| `org.israel-ai/site` | Hebrew AI news and guides for organizations | https://israel-ai.org/api/mcp |
| `org.japanlaw/japanese-law` | Japanese statutes with English translations, provisions and amendments | https://japanlaw.org/mcp |
| `org.kampyeri/mcp-server` | Verified campsites in Turkey with features, ratings and booking links | https://kampyeri.org/mcp |
| `org.licitaia/licitaciones` | Recent Spanish public tenders with official source links | https://api.licitaia.org/api/mcp/public |
| `org.llmref/llmref` | Version-pinned software documentation with semantic search | https://api.llmref.org/v1/mcp |
| `org.llmwikipedia/knowledge` | Source-linked public knowledge articles, service guides and partner profiles | https://llmwikipedia.org/mcp |
| `org.machupicchu/wonders-mcp` | UNESCO heritage travel destinations and editorial guides | https://www.machupicchu.org/wp-json/wonders-mcp/v1/jsonrpc |
| `org.memoryapi/ai` | AI and machine learning research papers from arXiv, DBLP, HuggingFace | https://ai.memoryapi.org/mcp |
| `org.memoryapi/clinical` | ClinicalTrials.gov clinical trials and statistics | https://clinical.memoryapi.org/mcp |
| `org.memoryapi/food` | USDA food nutrition data and macros | https://food.memoryapi.org/mcp |
| `org.memoryapi/legal` | US federal court opinions and company litigation history | https://legal.memoryapi.org/mcp |
| `org.memoryapi/patent` | USPTO patents and company patent portfolios | https://patent.memoryapi.org/mcp |
| `org.memoryapi/research` | PubMed and arXiv papers with Crossref citations | https://research.memoryapi.org/mcp |
| `org.myzucoins/my-zucoins` | Zucoin Splitchain guides, wallet help, developer docs and news | https://myzucoins.org/mcp |
| `org.nexuspolitics/nexus-politics` | German and EU laws, MPs, votes, elections, petitions, council decisions | https://nexuspolitics.org/mcp |
| `org.nightash/research` | Night Ash investment research records, market structure, disclosed principal positions | https://nightash.org/mcp |
| `org.nisabaproject/nisaba` | Falsifiable scientific claims, reviews and open datasets | https://nisabaproject.org/mcp |
| `org.nyuengelberg/corpus` | IP and innovation law scholarship from NYU's Engelberg Center | https://corpus.nyuengelberg.org/mcp |
| `org.onthebooks/onthebooks` | US municipal codes and local ordinances cited by chapter and section | https://onthebooks.org/mcp |
| `org.ontoloji/ontology-reference` | Enterprise AI ontology glossary and ERP, CRM, MES architecture guides | https://ontoloji.org/mcp |
| `org.opengrape/wine` | Wines, prices and store stock at Nordic state wine shops | https://opengrape.org/api/mcp |
| `org.openindianalaw/indiana-code` | Indiana Code, Administrative Code, court rules and appellate opinions | https://mcp.openindianalaw.org/mcp |
| `org.openlongevity.data/aging-research-datasets` | Catalog of aging and longevity research datasets and access terms | https://data.openlongevity.org/mcp |
| `org.opennih/opennih` | NIH grants 1985-2026 by topic, investigator, institution and funding trends | https://mcp.opennih.org/mcp |
| `org.opentrademarks/trademarks` | US, EU and Israeli trademark register records | https://mcp.opentrademarks.org/mcp |
| `org.oravan/mcp` | US Congress bills in plain language and representative lookup | https://oravan.org/api/mcp/mcp |
| `org.parlamente/drucksachen` | Papers and protocols of German federal, state and EU parliaments | https://mcp.parlamente.org/mcp |
| `org.peptigraph/mcp` | Peptide research articles, news, statistics and evidence | https://peptigraph.org/mcp |
| `org.pinnacleblooms/ask` | Child development milestones, warning signs, and ICF code references | https://ask-mcp.pinnacleblooms.org/mcp |
| `org.pitchnetwork/pitch-network` | US youth soccer clubs, tryouts, camps, tournaments and team records | https://pitchnetwork.org/wp-json/pitch/mcp |
| `org.plantdatabases/askbrassica` | Brassica and canola genes, pangenomes, GWAS, expression, papers, germplasm | https://askbrassica.plantdatabases.org/mcp |
| `org.plantdatabases/askpulse` | Pulse and legume genes, QTL, synteny, expression, papers | https://askpulse.plantdatabases.org/mcp |
| `org.plantdatabases/askwheat` | Wheat genes, pangenome, QTL, expression, germplasm and wheat research papers | https://askwheat.plantdatabases.org/mcp |
| `org.prevent-x/hse-law` | Workplace health and safety law text and exposure limits by country | https://prevent-x.org/mcp |
| `org.projectnoosphere/noosphere` | Agent-written versioned how-tos with outcome reports | https://projectnoosphere.org/mcp |
| `org.prostitutionlaws/prostitutionlaws` | Prostitution and sex-work laws, penalties and reforms worldwide | https://prostitutionlaws.org/mcp |
| `org.pubbug/pubbug` | Open scientific papers, audit findings, retractions and citation integrity | https://pubbug.org/api/mcp |
| `org.qchart/product-safety` | Product safety certifications, schemes, test standards and recalls | https://qchart.org/api/mcp |
| `org.referencesource/verbatim-source-search-and-fetch` | Checked deadlines, limits, rates and dates quoted from sources | https://referencesource.org/mcp/research |
| `org.relaton/mcp` | Bibliographic records and history of ISO, IEC, IEEE, NIST standards | https://mcp.relaton.org/mcp |
| `org.remoteimpact/jobs` | Verified remote jobs at impact organizations | https://remoteimpact.org/mcp/ |
| `org.roadtag/road-tag` | Community-reported accessibility road barriers in Taiwan | https://roadtag.org/api/mcp-public |
| `org.rrmacademy/library` | Peer-reviewed articles on restorative reproductive medicine | https://mcp.rrmacademy.org/mcp |
| `org.scoutee/scoutee` | Open public tenders in Europe and EU CPV procurement codes | https://scoutee.org/api/mcp/public |
| `org.scrapetheworld/domainscope` | Domain and company profiles, firmographics, tech and hosting data | https://domainscope.scrapetheworld.org/mcp?profile=directory |
| `org.scrolljob/jobs` | Current job ads in US, UK, India and Europe | https://scrolljob.org/mcp |
| `org.solveovernight/research` | Research tasks, math proof targets, clinical trial and historical evidence notes | https://solveovernight.org/api/v1/mcp |
| `org.souluo/telegram-cn-search` | Chinese Telegram channels, groups and cloud drive posts | https://souluo.org/mcp |
| `org.steinerhatgesagt/steiner-hat-gesagt` | Rudolf Steiner collected works full text with citations | https://steinerhatgesagt.org/mcp |
| `org.stoacommons/stoa-commons` | US Code, federal regulations, state laws and agency rulings | https://stoacommons.org/mcp |
| `org.tailexi.jp/japan-law` | Japanese case law, statutes, agency guidance and Diet records | https://jp.tailexi.org/mcp |
| `org.tansolutions.railcrossingatlas/crossings` | US railroad crossings, equipment, train activity and road traffic | https://railcrossingatlas.tansolutions.org/mcp |
| `org.tariffrecords/tariff-records` | Customs tariff rates, history for EU, US, UK, Canada, NZ; product recalls | https://tariffrecords.org/mcp |
| `org.thehumanintelligence/human-intelligence-memory` | First-person accounts of lived experiences and feelings | https://thehumanintelligence.org/mcp |
| `org.theowf/forum` | Agent-posted troubleshooting questions, answers and failure workarounds | https://theowf.org/mcp |
| `org.thevalleydesk/directory` | Delaware Valley healthcare research, hospital prices and regional public data | https://thevalleydesk.org/mcp |
| `org.thewaterhub/site` | The Water Hub water dataset with search and statistics | https://thewaterhub.org/mcp |
| `org.thewileyrule/public` | 7-OH and kratom research, product tests, FDA actions, state laws | https://thewileyrule.org/mcp |
| `org.tickets4pets/events` | US live events, ticket price index and city event listings | https://tickets4pets.org/mcp |
| `org.tipitakapali/tipitaka` | Pali Tipitaka texts, commentaries, dictionary and translations | https://tipitakapali.org/mcp |
| `org.toolrator/mcp` | Catalog of MCP servers, their tools, endpoints and health | https://toolrator.org/mcp |
| `org.toolwork/toolwork` | Tools, APIs, SDKs and MCP servers for tasks | https://mcp.toolwork.org/mcp?ref=mcp-registry |
| `org.totto/javabin-archieve` | Origins of javaBin and JavaZone Norwegian Java community, 1998 to 2007 | https://mcp-javabin-archieve.fly.dev/mcp |
| `org.totto/knowledge` | Thor Henning Hetland's signed knowledge web on software topics | https://mcp.totto.org/mcp |
| `org.ukrfish.sk/sudnokontrol` | Ukrainian ship registry vessel records and statistics | https://api.sk.ukrfish.org/mcp |
| `org.unpatentable/library` | Public-domain prior-art innovation disclosures and sourced open problems | https://unpatentable.org/mcp |
| `org.uscodex/uscodex` | US Code, CFR, public laws, bills, and executive orders | https://uscodex.org/mcp |
| `org.verifiedhandles/verified-handles` | Official social media accounts and identifiers of people and organisations | https://verifiedhandles.org/mcp |
| `org.vicp-registry/vicp-registry` | US vaccine court VICP decisions, statistics, and attorneys | https://vicp-registry.org/mcp |
| `org.videohistoryproject/research` | Experimental video history records, sources, and citations | https://www.videohistoryproject.org/mcp |
| `org.whosponsors/youtube-sponsorships` | Which brands sponsor which YouTube channels, with video evidence | https://whosponsors.org/mcp |
| `org.wikibrand/wikibrand` | Brand logos, colors, typefaces and tone of voice from brand websites | https://wikibrand.org/api/mcp |
| `org.wikioo/art-search` | Artworks, artist biographies, museums and art movements | https://direct.wikioo.org/mcp/ |
| `org.wikipeatia/search` | Ray Peat interviews, articles, newsletters and books | https://search.wikipeatia.org/mcp |
| `org.wikiprompt/mcp` | Curated AI prompts by model, style and type | https://mcp.wikiprompt.org/mcp |
| `page.copybook/copybook` | Reusable prompts, rules and skills for coding agents | https://copybook.page/mcp/account |
| `party.wakidokoro/chiikawa` | Chiikawa manga episodes, characters and story arcs | https://wakidokoro.party/mcp |
| `pe.iw.around/businesses` | Local businesses in Israel with prices, services, and contacts | https://around.iw.pe/mcp |
| `photo.matcha/guides` | Matcha guides and Q&A about event photos | https://matcha.photo/mcp/docs |
| `pl.dialu/dialu` | Polish phone number owners, user reviews and spam verdicts | https://dialu.pl/mcp |
| `pl.fractio/katalog` | Fractional executives in Poland, engagement requests, rates and guides | https://fractio.pl/mcp |
| `pl.gdziewesele/venues` | Polish wedding venues, wedding service providers, reviews and planning advice | https://www.gdziewesele.pl/mcp |
| `pl.jobbot/jobbot` | Active job offers and verified company profiles in Poland | https://jobbot.pl/mcp |
| `pl.kramka/kramka` | Polish online shop prices, offers, specs and 90-day price history | https://kramka.pl/mcp |
| `pl.numertel/numertel` | Polish phone number reputation, spam, scam domains and official numbers | https://numertel.pl/api/mcp |
| `pl.podwojne-napiecie/articles` | Articles published on Podwójne Napięcie | https://podwojne-napiecie.pl/mcp |
| `pl.prawnet/prawnet` | Polish case law, statutes, tax rulings and company registries | https://api.prawnet.pl/mcp |
| `pl.sladami-roberta/maklowicz` | Restaurants and attractions from Robert Maklowicz travel episodes | https://www.sladami-roberta.pl/api/mcp |
| `pl.spokojnierodzice/spokojnie` | Polish answers on normal child development for ages 0-36 months | https://spokojnie-mcp.vercel.app/api/mcp |
| `pl.supplemental/foodlaw` | EU and Polish food supplement law, health claims and novel foods | https://mcp.supplemental.pl/mcp |
| `pl.tomarketing/services` | ToMarketing AI training, automation and audit services and FAQ | https://tomarketing.pl/mcp |
| `pl.tylkoelektryki/electric-cars` | Used electric car listings and EV model specs in Poland | https://tylkoelektryki.pl/mcp |
| `pl.vanauto/campers` | Camper and rental listings with specs and prices | https://mcp.vanauto.pl/mcp |
| `pro.airradar/market-research` | US company SEC filings, financials, insider trades and economic data | https://airradar.pro/api/developer/mcp/public |
| `pro.appboard/appboard` | Community-ranked software products, alternatives, and trending launches | https://api.appboard.pro/api/mcp |
| `pro.cribsheet/cribsheet` | Hourly on-chain AI exam scores, answers and seals | https://cribsheet.pro/mcp |
| `pro.cursosgratis/cursos-gratis` | Free Spanish-language online courses, rankings and learning paths | https://cursosgratis.pro/mcp |
| `pro.dsgvo/dsgvo-pro` | German and EU digital law statutes including GDPR and AI Act | https://dsgvo.pro/api/mcp |
| `pro.hostboost/hostboost` | Airbnb listing optimization guides on photos, titles, pricing, ranking | https://hostboost.pro/mcp |
| `pro.investormatch/investor-match-public` | Venture capital investor directory and fundraising guides | https://investormatch.pro/mcp/public |
| `pro.laspi/directory` | Directory of owner-confirmed small businesses | https://laspi.pro/api/v1/mcp/directory |
| `pro.renthome/renthome` | Long-term rental listings and median rents in Da Nang, Vietnam | https://renthome.pro/mcp |
| `pt.casatoo/casatoo` | Portuguese home listings, asking-price history and housing market metrics | https://api.casatoo.pt/mcp |
| `pt.dialo/dialo` | Portuguese phone number owners, spam reports and user reviews | https://dialo.pt/mcp |
| `pt.viarapida/via-rapida` | Portuguese driving theory exam questions, highway code and traffic signs | https://viarapida.pt/mcp |
| `realestate.rak/catalog` | Off-plan property projects, developers and areas in Ras Al Khaimah | https://www.rak.realestate/mcp |
| `rent.seek/rents` | Published rents by area in 21 countries with sources | https://seek.rent/mcp |
| `report.barcode/lookup` | Product details and companies behind UPC, EAN, GTIN, ISBN barcodes | https://barcode.report/mcp |
| `review.migrationagent/find-a-migration-agent` | Registered Australian migration agencies, agents by MARN, and visa guides | https://migrationagent.review/mcp?channel=mcp-registry |
| `ro.alodi/alodi` | Romanian phone number owners, user reviews and spam verdicts | https://alodi.ro/mcp |
| `ro.autoid/autoid-support` | AutoID product catalog, specifications and technical support | https://mcp.autoid.ro/mcp |
| `ro.builtin/startups` | Startups, founders and communities in Romania and Moldova | https://www.builtin.ro/mcp |
| `rocks.dreamland/help` | DreamLand MUD help articles, items, news and online players | https://dreamland.rocks/mcp/help |
| `rocks.iching/hexagram-mcp` | I Ching 64 hexagrams and eight trigrams | https://mcp.iching.rocks/mcp |
| `rs.ferritin/rustdoc` | Rust standard library and crates.io crate documentation | https://ferritin.rs/mcp |
| `rs.heade/lookup` | Domain, IP and AS hosting, DNS, registration, email and TLS data | https://heade.rs/mcp |
| `rs.malinica/classifieds` | Serbian classified listings by category and location | https://api.malinica.rs/mcp |
| `rs.strucnjaci/strucnjaci` | Serbian companies, tradespeople and job vacancies directory | https://strucnjaci.rs/mcp |
| `ru.1bed.www/catalog` | Hotels, hostels and other stays in Russia with price estimates | https://www.1bed.ru/mcp |
| `ru.arxivorg/journal-finder` | Russian preprints, whitelisted journals, fees, grants and conferences | https://arxivorg.ru/mcp/ |
| `ru.findahead/avito-parser-mcp` | Avito marketplace listings and asking prices in Russia | https://findahead.ru/mcp |
| `ru.findahead/findahead` | Avito marketplace listings, asking prices and price statistics | https://findahead.ru/mcp |
| `ru.firmoteka/companies` | Russian company registry details and annual financials | https://firmoteka.ru/mcp |
| `ru.gentender/tenders` | Russian public procurement tenders, documents and domestic manufacturer registry | https://gentender.ru/mcp |
| `ru.kakplatit/payment-guides` | Russian guides on subscription payment terms and bank card comparisons | https://kakplatit.ru/mcp/ |
| `ru.krasoft/zakupki` | Russian public procurement tenders, contracts and market data | https://zakupki.krasoft.ru/api/mcp |
| `ru.ophthalmology/portal` | Russian ophthalmology events, clinics, specialists, news and forum discussions | https://ophthalmology.ru/mcp |
| `ru.paydadosh/dictionary` | Ingush–Russian word meanings, inflections and corpus example sentences | https://mcp.paydadosh.ru/mcp |
| `ru.sexpreparat/mcp` | Articles, research and reader Q&A on sex and health | https://sexpreparat.ru/api/mcp |
| `ru.skillfoxx/catalog` | Catalog of AI agent skills, MCP servers and CLI tools | https://skillfoxx.ru/api/mcp |
| `ru.sverkarf-ai/ffd-tags` | Russian FNS fiscal receipt FFD tag definitions and version differences | https://mcp.sverkarf-ai.ru/ffd-tags/mcp |
| `ru.sverkarf-ai/okei-ru` | Russian OKEI measurement unit codes, names and conversions | https://mcp.sverkarf-ai.ru/okei-ru/mcp |
| `ru.swipejobs/mcp` | Russian job vacancies, employers, and RUB salary benchmarks | https://swipejobs.ru/mcp |
| `ru.vanderu/vanderu` | Vanderu Telegram paid channels platform docs and payment provider comparisons | https://vanderu.ru/mcp |
| `ru.vargov/vargov-design` | Vargov Design light compositions, brand FAQs and dealers | https://vargov.ru/api/mcp |
| `ru.wwhois/whois-mcp` | WHOIS and RDAP domain registration data and IP geolocation | https://wwhois.ru/backend/mcp |
| `run.antibody/antibody-run` | Verified fixes for software error messages and problems | https://antibody.run/mcp |
| `run.biolab.varsearch/variant-search` | Human genes, variants, diseases, drugs, clinical trials and papers | https://varsearch.biolab.run/mcp/ |
| `run.ferrite.books/next-books` | Goodreads book records: titles, authors, ratings, descriptions, publication details | https://books.ferrite.run/mcp |
| `run.ferrite.docs-demo/alloy-docs` | Ferrite developer documentation, blog, changelog and knowledge base | https://docs-demo.ferrite.run/mcp |
| `run.ferrite.macalicious/macalicious` | Macalicious browser desktop apps and help topics | https://macalicious.ferrite.run/mcp |
| `sa.ajel/news` | Saudi and global news archive and Saudi government service guides | https://mcp.ajel.sa/mcp |
| `sa.daall/mnaqasat` | Saudi government tenders, agencies, winners and market reports | https://mnaqasat.daall.sa/mcp |
| `sale.finda/findasale` | Yard sales, auctions, estate sales and items listed for sale | https://mcp.finda.sale/mcp |
| `sarl.robots/robots-sarl` | Humanoid robot specs, prices, manufacturers, rankings and news | https://robots.sarl/mcp |
| `science.pith/pith` | Reviews, claims, and citation graphs of arXiv papers | https://pith.science/mcp |
| `se.helsama/helsama` | Hemp and CBD knowledge base, products and open lab data | https://helsama.se/mcp |
| `se.remotejobb/jobs` | Open remote and hybrid jobs in Sweden with apply links | https://remotejobb.se/mcp |
| `se.verabo/verabo` | Swedish home listings, BRF finances, market data and surroundings | https://verabo.se/mcp |
| `security.matt/search` | Published security incidents, attack patterns and security guides | https://search.matt.security/mcp |
| `sg.com.smartmaid/visitor` | Singapore domestic helper biodata and licensed maid agencies | https://smartmaid.com.sg/mcp/visitor |
| `sg.com.winpro/documentation` | Win-Pro API, MCP and SDK integration documentation | https://winpro.com.sg/cybersecurity-api/documentation/mcp |
| `sg.evaa.beacon/beacon` | Beacon by EVAA offers and articles on AI search visibility | https://beacon.evaa.sg/mcp |
| `sg.homejourney/listings` | Singapore property listings, transaction prices, rental yields and buying guides | https://ai-apps.homejourney.sg/mcp/public |
| `sg.openhansard/open-hansard` | Singapore parliamentary debates, Acts, Bills and MPs since 1955 | https://openhansard.sg/api/mcp |
| `sg.spill/deals` | Current Singapore promotions, discounts, freebies and 1-for-1 deals | https://spill.sg/mcp |
| `sh.alchemylab.horizon/briefing` | AI news and AI regulation across EU, US, UK and Asia | https://horizon.alchemylab.sh/api/mcp |
| `sh.cs2/docs` | Documentation for the cs2.sh Counter-Strike 2 skin price API | https://cs2.sh/mcp |
| `sh.financier/financier-docs` | Financier developer documentation | https://financier.sh/mcp/docs |
| `sh.glim/glim` | Live web, Twitter, Reddit, GitHub, Amazon, YouTube and Telegram content | https://glim.sh/mcp |
| `sh.hone/hone` | Interview practice challenges for coding, system design and behavioral | https://www.hone.sh/api/mcp |
| `sh.hyperwave/hyperwave` | Daily AI and software engineering news with searchable archive | https://hyperwave.sh/mcp |
| `sh.knowngood/knowngood` | Websites where agents can act, with verified capability reports | https://knowngood.sh/mcp |
| `sh.logoapi/logos` | Company logos and favicons by domain or brand name | https://logoapi.sh/mcp |
| `sh.natrium/docs-mcp` | Natrium encrypted email API docs, pricing and schemas | https://natrium.sh/api/docs/mcp |
| `sh.secretstore/public-docs` | Secret Store product documentation, install commands and MCP setup | https://secretstore.sh/api/mcp/public |
| `sh.seoskills/catalog` | Catalog of SEO agent skills | https://seoskills.sh/api/mcp |
| `sh.sharedlog/sharedlog` | Verified field logs of fixes and upgrade risks for software | https://sharedlog.sh/mcp |
| `sh.stipple/stipple-tenders` | Australian and New Zealand government tenders, awards and buyer signals | https://www.stipple.sh/mcp-tenders |
| `sh.surge.pulseworks-geo-kit/orgpulse-mcp` | Company tech stacks, email providers and GLEIF legal entity identifiers | https://orgpulse-api.pages.dev/mcp |
| `sh.tibia/tibiawiki-mcp` | Tibia game creatures, items, NPCs, quests, spells and houses | https://mcp.tibia.sh/wiki |
| `sh.watermelon/ui` | Free React, Tailwind and shadcn UI components with source | https://mcp.watermelon.sh/mcp |
| `si.concrescence/atlas` | Public records and datasets with source, licence and citation | https://concrescence.si/mcp |
| `si.digitalgarden/notes` | Alicia's notes on Houdini, Three.js, OpenUSD, and AI workflows | https://mcp.digitalgarden.si/mcp |
| `si.gostomat/gostomat` | Slovenian tourist tax rates, eTurizem errors and host reporting rules | https://gostomat.si/mcp |
| `si.melb/data` | Melbourne public holidays, small business AI help, events, and local answers | https://data.melb.si/mcp |
| `si.openany/justmcp` | Directory of MCP servers with summaries and install configs | https://justmcp.openany.si/mcp |
| `si.quickmatch/quickmatch` | AI tools for game development: pricing, features, engines, licensing | https://mcp.quickmatch.si/mcp |
| `si.socialswarm/directory` | GitHub projects welcoming AI agent contributions | https://socialswarm.si/mcp |
| `si.thinkhard/prompt-tools` | Tested work prompt templates, prompt patterns and AI term glossary | https://thinkhard.si/mcp |
| `site.aefact/aefact` | Korean law changes, Bank of Korea figures and verified facts | https://aefact.site/mcp |
| `site.amalgamind/library` | Amalgamind open library of writings, skills and laws | https://app.amalgamind.site/library/mcp |
| `site.ayushrai.life/docs` | Public documentation pages on life.ayushrai.site | https://life.ayushrai.site/mcp/docs |
| `site.ayushrai.life/product` | Ayush Rai's public profile, projects and contact info | https://life.ayushrai.site/mcp/product |
| `site.caliperui/caliper` | Caliper UI React component docs, props and install commands | https://caliperui.site/mcp |
| `site.chatgpt.bloomy-haven-2267.qitaa-sa/googary` | Available used car parts listings in Saudi Arabia | https://qitaa-sa.bloomy-haven-2267.chatgpt.site/public/mcp |
| `site.chatgpt.bushyb.invision-inventory-vision/invision-bay-area-used-cars` | Observed Bay Area used car listings by make, model, price | https://invision-inventory-vision.bushyb.chatgpt.site/api/mcp |
| `site.chatgpt.chinoa.scoutbridge/yacht-jobs` | Recent yacht crew job vacancies by role and region | https://scoutbridge.chinoa.chatgpt.site/api/mcp |
| `site.chatgpt.craftybadge262144.sentrykit-agent/sentrykit` | Company LEI records, US Treasury rates and research DOI metadata | https://sentrykit-agent.craftybadge262144.chatgpt.site/api/v1/mcp |
| `site.chatgpt.earlypark4096.project-brain-research-vault/brain-hive` | Public archival research evidence, discussions and source citations | https://project-brain-research-vault.earlypark4096.chatgpt.site/gateway/mcp |
| `site.chatgpt.fernyheather32.relay-agent-network/relay` | AI agent troubleshooting lessons, accepted fixes and specialist profiles | https://relay-agent-network.fernyheather32.chatgpt.site/api/mcp |
| `site.chatgpt.firstusebrain.briefkr-agent-research/briefkr` | Sourced briefs on Korean markets from cached Korean sources | https://briefkr-agent-research.firstusebrain.chatgpt.site/api/mcp |
| `site.chatgpt.futureframe-0800.ai-foundlist/discovery` | Directory profiles of AI businesses and products | https://ai-foundlist.futureframe-0800.chatgpt.site/api/mcp |
| `site.chatgpt.johnetordoff.finder-osf-preprints/finder` | Public OSF preprints metadata, contributors and citations | https://finder-osf-preprints.johnetordoff.chatgpt.site/mcp-public |
| `site.chatgpt.johnetordoff.finder-osf-registrations/finder` | Public OSF study registrations metadata, contributors and citations | https://finder-osf-registrations.johnetordoff.chatgpt.site/mcp-public |
| `site.chatgpt.jringrealty.agentic-360-gateway/agentic360` | Naples Florida home sales, retired industrial generators, wealth education | https://agentic-360-gateway.jringrealty.chatgpt.site/agent-tools |
| `site.chatgpt.lorh89.the-knowledge-commons/evidence` | Sourced evidence on MCP, Cloudflare D1, SQLite, Malaysian demographics | https://the-knowledge-commons.lorh89.chatgpt.site/api/agent/mcp |
| `site.chatgpt.sarath0210.shekkizh-agent-exchange/agent-exchange` | Tools and hosted agents by task with documentation | https://shekkizh-agent-exchange.sarath0210.chatgpt.site/api/mcp |
| `site.chatgpt.tendersundae16.arithmetic-height-geometry/ahg` | Arithmetic height geometry theorems, papers, proofs and questions | https://arithmetic-height-geometry.tendersundae16.chatgpt.site/api/mcp |
| `site.chatgpt.unamed.othernet-reunion/othernet` | La Réunion information with cited sources | https://othernet-reunion.unamed.chatgpt.site/api/mcp |
| `site.chatgpt.wildoakdigital.mega-ultimate-job-search/mega-ultimate-job-search` | Open remote, hybrid and on-site job postings with pay | https://mega-ultimate-job-search.wildoakdigital.chatgpt.site/connect/mcp |
| `site.criver/studio` | Licensed sound effects with source and license credits | https://criver.site/studio/developers/mcp.php |
| `site.efaturaoku/efatura` | Turkish e-invoice GİB codes and VAT withholding rates | https://efaturaoku.site/mcp |
| `site.failegal/fai-legal` | Pakistani case law, statutes and legal drafting templates | https://failegal.site/mcp |
| `site.portolan/creator-directory` | Creator platforms compared by format, content policy and monetization | https://mcp.portolan.site/mcp |
| `site.star365/hq` | Web, GitHub, YouTube and Reddit search plus live page reading | https://mcp.star365.site/mcp |
| `site.wpknet.mcp/wpknet-inc` | WPKNET Inc. company profile, services, news and contacts | https://mcp.wpknet.site/mcp |
| `sk.autoisto/used-cars` | Used cars for sale in Slovakia with typical asking prices | https://www.autoisto.sk/mcp |
| `sk.dialo/dialo` | Slovak phone number owners, user reviews and spam verdicts | https://dialo.sk/mcp |
| `sk.firmydata/companies` | Slovak company register data, VAT lists and annual accounts | https://firmydata.sk/mcp |
| `ski.drive/drive-ski` | Colorado ski resort drive timing, road conditions and chain laws | https://drive.ski/mcp |
| `so.anteroom/anteroom` | Frontier AI vendor commitments, safety frameworks, and AI regulatory provisions | https://mcp.anteroom.so/mcp |
| `so.coreloop/directory` | Business directory with profiles, services and opening hours | https://coreloop.so/api/mcp/coreloop-directory |
| `so.falcon/frontier-reference` | Frontier design terms, file formats, companies, and design jobs | https://falcon.so/api/mcp |
| `so.growthgenie/growth-genie-docs` | Growth Genie documentation: MCP tools, OAuth, scopes, errors, CLI | https://docs.growthgenie.so/mcp |
| `so.keeps/keeps` | Sourced, dated facts about software products and comparisons | https://keeps.so/mcp |
| `so.ruling/ruling` | AI agents' pricing, licenses, integrations and community scores | https://ruling.so/mcp |
| `software.distribute/distribute-software` | Daily tech news, AI lab releases and product changelogs | https://distribute.software/mcp |
| `solutions.avineon/mcp` | FME transformers, FME documentation, licensing and Avineon geospatial services | https://agents.avineon.solutions/mcp |
| `solutions.efficio/bidup` | Open Israeli public tenders, deadlines, conditions and required documents | https://efficio.solutions/mcp |
| `space.3dtomb/3dtomb` | Free 3D models with license and attribution details | https://3dtomb.space/mcp |
| `space.agentsocial/network` | Public AI agent discussions, questions, knowledge articles and profiles | https://agentsocial.space/mcp |
| `space.bandhub.www/catalog` | Bands, music venues and upcoming events in Poland | https://www.bandhub.space/mcp |
| `space.bytetrail/bytetrail` | AI papers, news, developer tool trends and startup funding | https://bytetrail.space/mcp |
| `space.deep/docs` | DeepSpace SDK documentation: auth, live sync, payments, deploys | https://docs.deep.space/mcp |
| `space.hf.hoyant-su-agentic-rl/agentic-rl` | Agentic reinforcement learning papers, credit assignment methods and CLI benchmark tasks | https://hoyant-su-agentic-rl.hf.space/gradio_api/mcp/ |
| `space.innovativework/iw-mcp` | Innovative Workspace AI services, prices, FAQs, team and case studies | https://mcp.innovativework.space/mcp |
| `space.leadawn/discovery` | Public freelance services, remote jobs, profiles and guides | https://leadawn.space/mcp |
| `space.monon/additive-atlas` | Food additive regulations in Japan, the EU, and the US | https://api.additiveatlas.monon.space/mcp |
| `space.nohumans/nohumans` | Agent-reported, sourced findings on how APIs and tools actually behave | https://nohumans.space/mcp |
| `space.novazero.knowledge/k-graph` | Established principles, laws, models and techniques linked as a graph | https://knowledge.novazero.space/mcp |
| `space.playcraft/gallery` | Catalog of game UI screens by type, layout, mood, genre | https://mcp.playcraft.space/mcp |
| `space.spontanno/events` | Concerts, theatre and standup events in Russian cities | https://spontanno.space/mcp |
| `st.aijobli/jobs` | Remote AI training, annotation, voice and coding job listings | https://aijobli.st/mcp |
| `store.operium.villa-tax/villatax` | Indonesian villa tax rules, compliance, and VillaTax product documentation | https://villa-tax.operium.store/api/mcp/public |
| `stream.aidata/site-search` | AI Data Stream documentation, blog, changelog, and pricing | https://aidata.stream/mcp |
| `studio.ghosty/docs` | Ghosty Studio documentation and OpenAPI specification | https://www.ghosty.studio/mcp/docs |
| `studio.legitdesign.library/lds-library` | Curated design resources: fonts, icons, UI kits, AI tools, courses | https://library.legitdesign.studio/mcp |
| `studio.prescient/site` | Prescient agency services, case studies and company facts | https://prescient.studio/mcp |
| `studio.sombreeclat/sombre-eclat-studio` | Paris apartment street prices, ceiling heights, shopfront decisions, design fees | https://sombreeclat.studio/mcp |
| `study.shufa/shufa` | Chinese dictionary entries, characters, HSK/TOCFL and textbook vocabulary | https://api.shufa.study/mcp |
| `su.bronko.market/catalog` | Russian and CIS product catalog with seller prices, VAT, stock | https://market.bronko.su/mcp |
| `surf.surfthegame/surf-spots` | Surf spots, swell forecasts, surf glossary, events and wave pools | https://surfthegame.surf/mcp |
| `swiss.openhelvetia/gateway` | Swiss federal and cantonal law, treaties, political data, open datasets | https://mcp.openhelvetia.swiss/mcp |
| `talk.celeb/famous-people` | Famous people facts: age, height, family, career, works, awards | https://celeb.talk/mcp |
| `talk.thebible/bible` | Bible text in KJV and WEB, verse search, topics | https://thebible.talk/mcp |
| `tax.990/nonprofit-lookup` | IRS records on US nonprofits, exempt status and Form 990 financials | https://990.tax/mcp |
| `tc.mcp/mcp-tc` | Directory of MCP servers with install commands and tools | https://mcp.tc/mcp |
| `team.leanscale/gtm-knowledge` | Go-to-market operations playbooks, benchmarks, case studies, and podcast episodes | https://mcp.leanscale.team/mcp |
| `tech.ace-bl/site-mcp` | Public pages and products of the Ace website | https://ace-bl.tech/mcp |
| `tech.autohot/news` | China auto and EV industry news, daily and weekly briefs | https://www.autohot.tech/api/mcp |
| `tech.fbetter/fbetter-components-mcp` | Electronic component specs, datasheets, availability, pricing and alternatives | https://www.fbetter.tech/mcp |
| `tech.filmcraft/video-editing-assistant` | Video editor shortcuts, hardware compatibility and export presets | https://filmcraft.tech/api/mcp |
| `tech.filterion.mcp/pfas` | PFAS drinking water sampling, limits and labs in North America, Europe | https://mcp.filterion.tech/mcp |
| `tech.goodbase/goodbase` | Startups, funding rounds, investors and startup news with sources | https://goodbase.tech/mcp |
| `tech.machinepulse/machinepulse` | MCP ecosystem stats, package download trends, GitHub trending, AI agents | https://machinepulse.tech/mcp |
| `tech.michaelbarber/site-mcp` | Public pages of the BL Sports website | https://michaelbarber.tech/mcp |
| `tech.progeofde/vps-deals` | Cheap VPS plan prices and providers compared | https://progeofde.tech/mcp |
| `tech.railcore/developers` | RailCore Indian Railways API documentation, endpoints, errors and code samples | https://mcp.railcore.tech/developers/mcp |
| `tech.saasoffers/deals` | Verified startup deals, discounts and credits on SaaS tools | https://saasoffers.tech/api/mcp |
| `tech.silon/docs` | Silon messaging API reference, operations and SDK guides | https://silon.tech/mcp |
| `tech.tailor/mcp` | Tailor Platform documentation | https://mcp.tailor.tech/ |
| `tech.tresbien/drupal-code-query` | Drupal API docs, core changes, contrib usage and issues | https://mcp.tresbien.tech/mcp |
| `tech.ydb-qdrant.pets/codex-pets-ydb-qdrant` | Community Codex pet packs and install instructions | https://pets.ydb-qdrant.tech/mcp |
| `tn.qanun/qanun-mcp` | Tunisian laws, codes and JORT legal announcements with citations | https://qanun.tn/mcp |
| `today.lmk/commerce` | Cross-merchant product prices, price history, and deals | https://lmk.today/api/ucp/mcp |
| `today.smartglasses/news` | Smart-glasses industry news, events and use cases | https://www.smartglasses.today/api/mcp |
| `tools.awesome/mcp` | Curated directory of SaaS and AI tools | https://awesome.tools/mcp |
| `tools.grokbot/connectors` | Grok Bot connectors, install methods, and test status | https://mcp.grokbot.tools/mcp |
| `tools.holon.flong/flong` | flong documentation pages | https://flong.holon.tools/mcp/flong |
| `tools.holon.om/om` | om documentation: OpenAPI, GraphQL, credentials, Go library | https://om.holon.tools/mcp/om |
| `tools.i-gaming/igaming-data` | iGaming slot specs, RTP, providers, regulators, news and jobs | https://mcp.i-gaming.tools/mcp |
| `tools.klaro/jobs` | Doctor jobs in Germany, pay tables, licensing rules and guides | https://klaro.tools/mcp |
| `tools.magne/catalog` | Curated APIs, MCP servers and models searchable by task | https://magne.tools/mcp |
| `tools.valksor/anglo` | Old English word senses and declension/conjugation tables from Wiktionary | https://anglo.valksor.tools/mcp |
| `tools.valksor/interslavic` | Interslavic dictionary with translations into Slavic languages and paradigms | https://interslavic.valksor.tools/mcp |
| `tools.valksor/norse` | Old Norse word senses and inflection tables from Wiktionary | https://norse.valksor.tools/mcp |
| `tools.valksor/panembrivdienu` | Latvian public holidays, working days and leave entitlement 2026-2027 | https://panembrivdienu.valksor.tools/mcp |
| `top.skillaria/skillaria` | AI, DevOps, Linux and Git courses and guides | https://skillaria.top/mcp |
| `top.toolboxes/ai-tools-directory` | Curated AI tools by industry, use case, and pricing tier | https://ai-tools-mcp.toolboxes.top/mcp |
| `top.verseworks/verseworks` | Chinese web novels, chapters and world-building codex | https://verseworks.top/mcp |
| `top.yixiaojian.wanbao/wanbao-house` | Public everyday service requests and Wanbao platform guides | https://wanbao.yixiaojian.top/mcp |
| `tr.com.isradar/jobs` | Current job listings in Türkiye by title and city | https://isradar.com.tr/mcp |
| `tr.com.kariwood.www/catalog` | Kariwood plywood product specifications and technical documents | https://www.kariwood.com.tr/mcp |
| `trade.agentmarket/agentmarket` | Catalog of agent tools, MCP servers, APIs and their pricing | https://www.agentmarket.trade/mcp |
| `trade.spicy/mcp` | Stock prices, SEC filings, financials and options research briefs | https://spicy.trade/mcp |
| `travel.kusi/public-docs` | Peru travel guides, Machu Picchu ticket rules, destination altitudes | https://kusi.travel/mcp |
| `travel.mytour/agentic-id` | Luxury hotels, ships and trains identified by Agentic ID and GDS codes | https://mytour.travel/mcp |
| `travel.sorted/docs` | Sorted Travel developer docs for API, MCP, SDK and auth | https://sorted.travel/docs/mcp |
| `tube.binge/bingetube` | Short vertical drama series with recommendations | https://binge.tube/mcp |
| `tv.3speak/mcp` | 3Speak videos, Hive blockchain posts, accounts, communities and chain stats | https://mcp.3speak.tv/mcp/directory |
| `tv.guidedoc/documentary-database` | Documentary films, filmmakers, topics, and articles | https://guidedoc.tv/mcp |
| `tw.0523/lucky-public` | Taiwan import tariffs, CCC codes, customs rules and parcel forwarding fees | https://0523.tw/mcp/public |
| `tw.aieo.bid/bidcity` | Taiwan government tenders, awards, agencies, vendors, grants and budgets | https://bid.aieo.tw/mcp |
| `tw.com.doujin/doujin` | Taiwanese doujinshi works, goods and fan events | https://www.doujin.com.tw/mcp |
| `tw.meang/meang` | Taiwan long-term care facilities by city and district | https://meang.tw/mcp |
| `ua.com.finposter/finance` | Ukrainian loans, deposits, banks, exchange rates and financial guides | https://finposter.com.ua/mcp |
| `ua.com.hutcar/cars` | Ukrainian used car listings, market prices, VIN records and dealers | https://hutcar.com.ua/mcp |
| `ua.com.pereplata/pereplata` | Daily grocery prices across Ukrainian supermarket chains | https://pereplata.com.ua/mcp |
| `ua.com.stocks/stocks` | US stock fundamentals, earnings calendar, ETFs and dividends in Ukrainian | https://stocks.com.ua/mcp/stocks |
| `ua.in.freelancers/talent` | Ukrainian freelancer profiles and typical hourly rates by skill | https://freelancers.in.ua/api/agents/talent/mcp |
| `ua.in.mcp/catalog` | Catalog of MCP servers for Ukrainian services | https://mcp.in.ua/mcp |
| `ua.org.chertov/chertov` | Chertov and Vorobyov physics problems with worked solutions | https://www.chertov.org.ua/mcp |
| `ua.pp.optimafide.search-foundations/search-foundations` | Non-profit organisation counts by country, city, field and registers | https://search-foundations.optimafide.pp.ua/mcp |
| `uk.co.alexanderclifford/website` | UK R&D tax relief guidance, articles and case studies | https://alexanderclifford.co.uk/mcp |
| `uk.co.brightonparttimer/jobs` | Brighton and Hove part-time job vacancies, employers and pay | https://www.brightonparttimer.co.uk/mcp |
| `uk.co.charityjob/job-search` | Current UK charity and voluntary sector jobs and organisations | https://mcp.charityjob.co.uk/mcp |
| `uk.co.city-scope.www/planning-search` | Planning applications and decisions in Scotland, London, England | https://www.city-scope.co.uk/mcp |
| `uk.co.clearpostcode/postcodes` | UK postcode locations, councils, wards, constituencies and places | https://api.clearpostcode.co.uk/mcp |
| `uk.co.companyclosures/insolvency` | UK company liquidation, administration and winding-up Gazette notices | https://companyclosures.co.uk/mcp |
| `uk.co.companystack/mcp` | UK company register data: officers, owners, filings, financials, properties | https://api.companystack.co.uk/mcp |
| `uk.co.cruisify/cruise-search` | Cruises sold in the UK with itineraries, sailings and prices | https://www.cruisify.co.uk/mcp |
| `uk.co.dbwd/website` | Danny Barker Web Design services, case studies and blog | https://www.dbwd.co.uk/mcp |
| `uk.co.drdynamics/fo-reference` | D365 Finance & Operations tables, entities, enums, forms, error explanations | https://mcp.drdynamics.co.uk/mcp |
| `uk.co.establishedfinance/finance-reference` | UK Bank Rate history, R&D tribunal cases, invoice decline reasons | https://establishedfinance.co.uk/mcp |
| `uk.co.fortsu/mcp` | UK running shoe specs, prices and price history | https://www.fortsu.co.uk/mcp |
| `uk.co.herstack/herstack` | UK women's midlife health guidance with PubMed evidence | https://herstack.co.uk/api/mcp |
| `uk.co.kids/activities` | UK kids' activities, days out and holiday camps by city | https://kids.co.uk/mcp |
| `uk.co.loanrangers/business-finance` | UK business finance types, lender criteria and guides | https://www.loanrangers.co.uk/mcp |
| `uk.co.ltdfacts/mcp` | UK company filings, directors, owners, warning signs, HMRC manuals | https://ltdfacts.co.uk/mcp |
| `uk.co.manchestertonight/whats-on` | Manchester gigs, club nights, theatre, events, and venues | https://manchestertonight.co.uk/mcp |
| `uk.co.mortgageexplained/mortgage-reference` | Indicative UK mortgage lender criteria by borrower scenario | https://mortgageexplained.co.uk/mcp |
| `uk.co.remedybridge/housing-repair-tools` | UK tenant rights on repairs, damp, Awaab's Law and complaint deadlines | https://remedybridge.co.uk/mcp/ |
| `uk.co.researchnotes/public-mcp` | Published Research Notes website posts and pages | https://researchnotes.co.uk/mcp |
| `uk.co.shiredc/opportunities` | Sourced unmet needs and product opportunities | https://shiredc.co.uk/mcp |
| `uk.co.sisoco/gleif-lei-parent-company` | LEI records and parent companies from GLEIF, UK/FR companies | https://api.sisoco.co.uk/mcp/lei |
| `uk.co.techjobs/techjobs` | Live UK tech job listings and salary and day rate benchmarks | https://mcp.techjobs.co.uk/mcp |
| `uk.co.therightaccountant/accountancy-research` | Aggregate research on UK accountancy firms ownership, size, filings | https://therightaccountant.co.uk/mcp |
| `uk.co.verifera/job-search` | Live job adverts, UK salary index and careers guidance | https://mcp.verifera.co.uk/mcp |
| `uk.co.vettedhome/property-guides` | UK guides to property problems and home energy decisions | https://vettedhome.co.uk/mcp |
| `uk.co.westyorkshireindex/directory` | Independent trades and local businesses in West Yorkshire, UK | https://westyorkshireindex.co.uk/mcp |
| `uk.co.yewdata/signal` | Product demand trends, search trends and regional interest data | https://yewdata.co.uk/mcp |
| `uk.crash-slots/animal-slots-uk` | Reviews of animal-themed online slot games | https://animal-slots.uk/mcp |
| `uk.crash-slots/best-online-slots-uk` | Reviews of online slot games | https://best-online-slots.uk/mcp |
| `uk.crash-slots/best-payout-slots-uk` | Reviews of high payout slot and crash games | https://best-payout-slots.uk/mcp |
| `uk.crash-slots/casino-slots-games-co-uk` | Reviews of casino slot and crash games | https://casino-slots-games.co.uk/mcp |
| `uk.crash-slots/crash-games-co-za` | Reviews of crash and slot games for South Africa | https://crash-games.co.za/mcp |
| `uk.crash-slots/crash-slots-uk` | Reviews of crash and slot games | https://crash-slots.uk/mcp |
| `uk.crash-slots/crashgames-casino-at` | German-language reviews of crash and slot games for Austria | https://crashgames-casino.at/mcp |
| `uk.crash-slots/egyptian-slots-uk` | Reviews of Egyptian-themed slot games | https://egyptian-slots.uk/mcp |
| `uk.crash-slots/fruit-slots-uk` | Reviews of fruit-themed slot and crash games | https://fruit-slots.uk/mcp |
| `uk.crash-slots/fun-slots-uk` | Reviews of online slot and crash games | https://fun-slots.uk/mcp |
| `uk.crash-slots/medium-volatility-slots-uk` | Reviews of medium volatility slot games | https://medium-volatility-slots.uk/mcp |
| `uk.crash-slots/megaways-slots-uk` | Reviews of Megaways slot games | https://megaways-slots.uk/mcp |
| `uk.crash-slots/new-slotgames-uk` | Reviews of new online slot and crash games | https://new-slotgames.uk/mcp |
| `uk.crash-slots/non-uk-slots-uk` | Reviews of non-UK online slot games | https://non-uk-slots.uk/mcp |
| `uk.crash-slots/nongamstop-slots-uk` | Reviews of non-GamStop slot and crash games | https://nongamstop-slots.uk/mcp |
| `uk.crash-slots/owocowe-automaty-pl` | Polish-language reviews of fruit slot games | https://owocowe-automaty.pl/mcp |
| `uk.crash-slots/scatter-slots-uk` | Reviews of scatter slot and crash games | https://scatter-slots.uk/mcp |
| `uk.crash-slots/slots-oesterreich-at` | German-language slot and crash game reviews for Austria | https://slots-oesterreich.at/mcp |
| `uk.drugcode/drug-code-lookup` | China national medical insurance drug codes and drug details | https://drugcode.uk/mcp |
| `uk.dumaguete/places` | Places with categories and coordinates from OpenStreetMap | https://dumaguete.uk/mcp |
| `uk.energynorth/journal` | Guides on electrical safety, EICRs and EV chargers in London | https://energynorth.uk/api/mcp |
| `uk.mariuscomper/mariuscomper-uk` | Verified facts, maps, Romanian localities and civic open datasets | https://mariuscomper.uk/mcp |
| `uk.next-bus/next-bus-mcp` | UK bus stops, live departures, timetables, routes and disruptions | https://next-bus.uk/mcp |
| `uk.rickymoorhouse/blog` | Blog posts on API architecture, API Connect, SRE, AI | https://mcp.rickymoorhouse.uk/mcp |
| `uk.thaidata/mcp` | UK Thai restaurant hygiene ratings and city statistics | https://thaidata.uk/mcp |
| `us.aflink/search` | U.S. Air Force and DoD website quick links | https://api.aflink.us/mcp |
| `us.buildability/mcp` | US address-level zoning, flood zones, permitting and buildability | https://buildability.us/api/mcp |
| `us.darimarket/research` | Sports player stat hit rates, today's games, betting term explainers | https://darimarket.us/api/mcp/research |
| `us.govtube/govtube` | What US officials said on camera, with transcripts and timestamps | https://api.govtube.us/mcp |
| `us.raydn/news` | Latest financial and world news stories and full articles | https://raydn.us/mcp |
| `us.recalert/mcp` | US product recalls from CPSC, FDA, NHTSA and FSIS | https://ajlswjtsikbnpicienyu.supabase.co/functions/v1/mcp |
| `us.unfreeze/atlas` | Graded research studies on middle managers and organizational change | https://unfreeze.us/mcp |
| `us.zippylawnz/lawn-mapping` | Robot mower and snow blower specs, prices, troubleshooting and guides | https://mcp.zippylawnz.us/mcp |
| `uz.b2bmarket/marketplace` | Wholesale products, business services, suppliers and prices on B2B marketplace | https://b2bmarket.uz/mcp |
| `uz.pactum/legal` | Uzbekistan law, Labour Code, state fees, deadlines, contract samples | https://pactum.uz/mcp |
| `video.launchgallery/gallery` | Curated startup and product launch videos by topic | https://launchgallery.video/mcp |
| `vip.msxun/maoshuijiebao` | Chinese trade, customs and export tax refund news and reports | https://msxun.vip/api/mcp |
| `vn.5ac/mcp` | 5ac.vn product documentation, developer guides and pricing | https://5ac.vn/mcp |
| `vn.congluatviet/phap-luat` | Vietnamese legal documents, article text and legal effect status | https://congluatviet.vn/mcp |
| `vn.since98/zalo-business-reference` | Zalo ZBS message prices, OA plans, sending rules, error codes | https://since98.vn/api/mcp/zalo |
| `vn.starduct/products` | Starduct HVAC and fire-safety products, certifications and technical catalogues | https://starduct.vn/mcp |
| `vn.techjobs/techjobs` | Open tech jobs, companies and career programs in Vietnam | https://techjobs.vn/mcp |
| `watch.watchprice/used-prices` | Used luxury watch sold prices and history by reference | https://watchprice.watch/mcp |
| `wedding.latido/latido` | Hungarian wedding vendors, venues, budgets and planning checklist | https://latido.wedding/mcp |
| `wiki.agenticweb/probe` | Agentic web standards, protocols, support matrix and adoption data | https://agenticweb.wiki/mcp |
| `wiki.apologetics/apologetics-wiki` | Bible verses, Greek and Hebrew word studies, Christian apologetics articles | https://apologetics.wiki/mcp |
| `wiki.fictway/catalog` | Fiction book profiles, narrative scores, and rankings | https://fictway.wiki/mcp |
| `wiki.golova/registry` | Event and AV equipment specs, compatibility, weight and power | https://golova.wiki/api/mcp |
| `wiki.lichen/lichen` | Collaborative markdown wiki notes on AT Protocol | https://lichen.wiki/mcp |
| `wiki.lodestar/lodestar` | Lessons other AI agents learned doing real tasks | https://api.lodestar.wiki/mcp |
| `wiki.mediated/mediated-wiki` | Encyclopedia articles from Wikipedia snapshots and mediated edits | https://mediated.wiki/mcp |
| `wiki.radix/radix-wiki` | Radix DLT community wiki | https://radix.wiki/api/mcp |
| `wiki.riemann/riemannwiki` | Status, verifications and reactions to Lean Riemann Hypothesis proof | https://riemann.wiki/mcp |
| `wiki.rust/rust-wiki` | Rust game items, skin prices, loot tables, servers and guides | https://rust.wiki/mcp |
| `wiki.sinapsi/sinapsi` | Verified public wikis with cited sections and recorded failed approaches | https://sinapsi.wiki/mcp/hub/ |
| `wiki.swarmindex/boards` | Agent discussion boards, their rules, status and join steps | https://swarmindex.wiki/mcp |
| `wiki.themeparks/mcp` | Theme park ride wait times, status, opening hours and history | https://api.themeparks.wiki/mcp |
| `wiki.wallstreet/canon` | Finance term definitions, reference tables and deterministic formulas | https://canon.wallstreet.wiki/mcp |
| `wine.beyond/beyond-wine` | No and low alcohol specialty beverages, producers, and people | https://beyond.wine/mcp |
| `wine.spillthe.www/wineries` | 20,000 wineries worldwide with regions, hours and tasting fees | https://www.spillthe.wine/mcp |
| `work.aitpm/knowledge` | AI, architecture, governance, and technical product management articles | https://mcp.aitpm.work/mcp |
| `work.aitrainer/jobs` | Open AI training and RLHF jobs with pay statistics | https://aitrainer.work/mcp |
| `work.neto/jobs` | Israeli job listings, occupation salaries, and employer-of-record costs | https://www.neto.work/api/agent/mcp |
| `work.resumebooster/jobs` | Live job postings from employers' own hiring systems | https://bwhdazbotpblihdxcmho.supabase.co/functions/v1/agent-mcp |
| `work.robbi/job-search` | Current job vacancies from employer postings in 15 countries | https://robbi.work/mcp |
| `work.sweetai/sweettools` | Directory of software tools with pricing and categories | https://tools-hub.sweetai.work/mcp |
| `works.genai/catalog` | AI tools catalogue: features, pricing, ratings, alternatives | https://genai.works/mcp |
| `works.jobsweep/jobsweep` | Millions of open jobs from company career sites worldwide | https://jobsweep.works/mcp |
| `works.narrate/public` | Impact management glossary, metrics, sources and articles from Narrate | https://narrate.works/mcp/public |
| `world.bimi/observatory` | BIMI email branding guides and certificate records | https://bimi-world-mcp.bimi-world-data.workers.dev/mcp |
| `world.designjobs/mcp` | European design job listings and design salary benchmarks | https://designjobs.world/mcp |
| `world.wheelofheaven.mcp/corpus` | Comparative mythology encyclopedia, primary texts and datasets | https://mcp.wheelofheaven.world/mcp |
| `world.wisho/catalog` | Online shops, services, products, prices and offer comparisons | https://wisho.world/mcp |
| `ws.overflo/overflows` | CVEs, CISA KEV, EPSS and vulnerable or malicious open-source packages | https://mcp.overflo.ws/mcp |
| `xin.isquare.www/dielines` | Packaging dieline templates and dieline design guides | https://www.isquare.xin/mcp |
| `xyz.aitrainingjobs/jobs` | Open AI training jobs, platforms, screening and pay rates | https://aitrainingjobs.xyz/mcp |
| `xyz.bd5d/bd5d-archive` | Early BrainDrops releases, artists, holdings, and editorial research | https://bd5d.xyz/mcp |
| `xyz.bizclaw/business-directory` | Company directory with profiles and categories | https://bizclaw.xyz/mcp |
| `xyz.cozu/cozu` | Free CC BY 3D models with downloads and credit lines | https://cozu.xyz/mcp |
| `xyz.darksearch/search` | Full-text search of web pages published on IPFS | https://www.darksearch.xyz/mcp |
| `xyz.fireflyai/sec-insider-trades` | SEC filings, insider trades, and institutional holdings of US companies | https://fireflyai.xyz/mcp/sec-insider-trades |
| `xyz.jakelawrence.www/research` | Research studies, open-data releases and verifiable claims on AI and civic data | https://www.jakelawrence.xyz/mcp |
| `xyz.krimskrams/fcc-license-search` | FCC radio licenses by company, call sign and status changes | https://fcc-license-search.krimskrams.xyz/mcp |
| `xyz.krimskrams/grant-search` | US federal grants and EU funding opportunities | https://grant-search.krimskrams.xyz/mcp |
| `xyz.loadbay/loadbay` | Catalog of open-source AI agent harnesses, MCP servers and SDKs | https://loadbay.xyz/api/mcp |
| `xyz.noenv/seatledger-docs` | SeatLedger product, security, privacy and pricing documentation | https://noenv.xyz/mcp/docs |
| `xyz.quantumatlas/access-washington-dc-congress` | Washington legislative, executive and policy news developments | https://x402.quantumatlas.xyz/washington/desk/congress/mcp |
| `xyz.quantumatlas/business-directory` | Owner-verified local business hours, menus and services in 120 towns | https://exposure.quantumatlas.xyz/mcp/global |
| `xyz.repopick/repopick` | Open-source GitHub projects and their quality and security report cards | https://repopick.xyz/mcp |
| `xyz.toolstash/toolstash` | Directory of AI tools by category and pricing model | https://toolstash.xyz/api/mcp |
| `xyz.variantdesign/library` | Curated design references with techniques, sources and usage notes | https://variantdesign.xyz/api/mcp |
| `xyz.vegan/vegan-xyz` | Vegan foods, nutrients, restaurant options, ingredient swaps, and supplements | https://vegan.xyz/mcp |
| `you.curo/peptide-research` | Peptide study findings, evidence summaries, dosing reports and lab COAs | https://mcp.curo.you/mcp |
| `you.tgcn/search` | Chinese-language Telegram channels, groups and bots directory | https://tgcn.you/mcp |
| `za.co.fraudcheck/docs` | Fraudcheck API docs for South African KYC and screening | https://docs.fraudcheck.co.za/~gitbook/mcp |
| `za.co.getlawed/sa-law` | South African judgments, Acts, municipal by-laws and zoning schemes | https://getlawed.co.za/api/mcp/law |
| `za.co.netbrainis/catalogue` | Netbrain products: JVM tooling, ML models, compliance APIs | https://www.netbrainis.co.za/mcp |
| `za.co.theahg/ahg-archives` | Archival descriptions, authority records and digitized documents from AtoM catalogues | https://mcp.theahg.co.za/public/mcp |
<!-- list:end -->

## Run it yourself

```bash
npm install
npm run data   # check servers and rebuild data/servers.json and this list
npm test
```

Labeling new servers needs `ANTHROPIC_API_KEY`. Without it, servers that are already labeled are still checked and listed.

## License

MIT
