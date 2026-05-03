# Building a Portfolio-Aware Pokémon TCG Deck Generation App

## Executive summary

A strong product in this category should not be framed as “an AI that builds decks,” but as a **rules-faithful optimization system** with four layers: a portfolio-ingestion layer, a deterministic legality engine tied to official Play! resources, a multi-objective deck-construction engine, and a language layer that explains the results in plain English. The official resource stack already gives you the pieces you need for a source-of-truth approach: the searchable card database, the organized-play resources page linking the tournament handbook, deck-list forms, errata, and promo-card legality status, plus official rotation and product-legality announcements. citeturn45view0turn45view1turn34search0turn37search8

The best launch strategy is a **Standard-first MVP** with casual and budget modes, fed by hybrid portfolio ingestion: CSV/plaintext import, camera/batch image upload with human verification, and manual entry/editing. Competitive Expanded should be a phase-two feature, because it has a larger card pool, an official banned list, and additional operational complexity; the surfaced official materials also show that the digital game environment does not always match the tournament ruleset in real time, which complicates using the official game as a validation target. citeturn14search0turn34search6turn35view0

The core moat is not merely generating one legal deck. It is generating **multiple usable decks from one owned collection** for distinct jobs: ladder-ready Standard, paper Expanded, budget upgrades, casual/theme decks, combo shells, and matchup-targeted counter decks. Existing services already cover pieces of the workflow—scanning, pricing, deck building, tournament analytics, collection overlays, and digital play—but the surfaced feature sets do not show an end-to-end system that starts from a physical card portfolio, resolves print ambiguity, enforces official legality, optimizes for a chosen goal, and explains *why* each proposed list fits the user’s collection and objective. citeturn27view1turn17view2turn18view3turn32view0turn30view0turn30view1turn13search17

Commercially, the biggest non-technical risk is intellectual property and data licensing. Official Pokémon support explicitly says it is not in a position to review requests to use Pokémon IP and asks projects not to use or associate that IP with their projects, while Pokémon legal pages say site content should be assumed copyrighted. On the data side, TCGplayer’s API is no longer granting new access, and its terms restrict competitive reuse and scraping. That means a serious product should treat official legality content as authoritative, third-party APIs as operational aids, and legal review as a launch blocker rather than a cleanup task. citeturn24view0turn11search2turn43search0turn24view2

## Product scope and rules engine

A reliable app should center its compliance model on the resources page of entity["organization","Play! Pokémon","organized play program"], because that page is the public index for the TCG Tournament Handbook, deck-list forms, errata, and promo-card legality status. Meanwhile, official Pokémon support documents that the card database supports advanced search by keyword, card type, attack text, special rules, expansion, and—crucially—**format**. In practice, that means your app should maintain a daily legality snapshot from official sources and use external APIs only as caches or convenience layers. citeturn45view1turn45view0

### Hard constraints the generator must enforce

| Constraint area | What the system must enforce | Why it matters |
| --- | --- | --- |
| Deck size and baseline validity | Exactly **60 cards**, at least **1 Basic Pokémon**, and no more than **4 copies of a card with the same name**, except Basic Energy. | This is the first legality gate. Any generator that violates this should fail before scoring candidates. citeturn3search4 |
| Standard legality | For in-person Standard, the 2026 rotation takes effect on **April 10, 2026**; official surfaced materials indicate cards with regulation marks **H, I, and J** are legal after rotation. | Standard deck generation must be date-aware and season-aware, not hard-coded. citeturn34search0turn0search1 |
| Banned lists | Official surfaced materials say **no cards are currently banned in Standard**, while Expanded has a maintained banned-card list. | The legality service must model bans separately from set rotation. citeturn14search0turn37search4 |
| New-set legality window | Official announcements say Pokémon TCG products become tournament legal **two weeks after release**, with set-specific clarification when product release structures differ. | “Newest set available in stores” is not the same as “tournament legal now.” citeturn37search8turn37search7 |
| One-of mechanics encoded in card rules/text | **ACE SPEC** cards are limited to one per deck; official rulebook/glossary snippets also show **Radiant Pokémon** are limited to one per deck. Older formats may require handling older one-of mechanics such as Prism Star cards. | The engine must support card-tag or rule-box based constraints, not just a universal four-copy cap. citeturn28search2turn28search5turn28search22turn28search0turn35view0 |
| Reprints, promo legality, and errata | Official resources expose both **promo-card legality status** and **TCG errata**. | A rules-faithful app must resolve “same-name reprint” and “text corrected by errata” cases before deck export. citeturn45view1turn29search13turn37search1 |
| Turn-structure constraints that affect deck design | Official cards/rulebook snippets establish that players may play **only 1 Supporter card per turn**, may play **as many Item cards as they like**, may play **only 1 Stadium card each turn**, and normally attach Energy **once per turn**. | These are gameplay rules, but they strongly shape deck-construction heuristics, consistency metrics, and solver objectives. citeturn29search0turn29search1turn29search10turn29search12turn29search7 |

The most important architectural consequence is that legality should be a **deterministic service**, not a model judgment. A large language model can explain a legality ruling, but it should never be the source of that ruling. Your app should encode hard rules in a rules DSL or policy engine with versioned snapshots by date, format, and rule revision, then expose those rulings to the generator and UI as machine-readable constraints. The reason is simple: official legality changes by rotation, release date, errata, promo status, and bans, and some restrictions are global while others are card-specific. citeturn45view1turn34search0turn37search8turn29search13turn14search0

### Portfolio ingestion and card mapping

The ingestion pipeline should support four input classes on day one: **CSV**, **plaintext deck/list import**, **images**, and **manual entry**. TCGplayer’s own app and help docs show that collection lists can be saved and exported as **CSV** or **plaintext**, cards can be added **manually**, and scans can be saved into named collection lists. Official Pokémon support also confirms that the official card database can be searched by format, expansion, keyword, and special rules, which makes it suitable as the authority behind ambiguity resolution screens. citeturn27view1turn27view0turn45view0

The product should treat image recognition as a **hybrid vision-plus-review** workflow, not a fire-and-forget OCR step. TCGplayer’s own materials are revealing here: the company markets Roca Vision-based Scan & Identify as highly accurate and large-scale, but its FAQ and scanning guides still warn that set/version identification can be wrong when different printings share art, and they explicitly tell users to verify the selected version, set, foil type, condition, and language. That is exactly the failure mode a Pokémon portfolio app must design around, because competitive legality often depends on the exact printing, regulation mark, or legal reprint relationship. citeturn27view3turn27view1turn27view2

A robust canonical card model should therefore track at least: `canonical_card_id`, `card_name`, `set_id`, `collector_number`, `supertype/subtypes`, `attacks`, `retreat_cost`, `weaknesses/resistances`, `legalities`, `regulation_mark`, `image_urls`, `language`, `finish/foil`, `condition`, `source_provider_ids`, and `ownership_count`. The public PokéTCG docs are useful here because they expose card and set objects with `legalities`, `regulationMark`, `images`, set metadata, and linked price fields; however, the same service’s terms state that price and legality data are **informational only** and not guaranteed. That makes it an excellent operational cache, but not a final arbiter. citeturn44view0turn44view1turn44view3turn24view3

### Data sources to prioritize

| Source | Priority | Best use | Key strengths | Key caveats | Evidence |
| --- | --- | --- | --- | --- | --- |
| Official Pokémon card database + official support/resources | Highest | Legality, card search, format filters, rules, errata, promo-card status | Official authority; searchable by format and special rules; resources page links the canonical organized-play docs | Not surfaced as a public general-purpose JSON developer API in the materials reviewed | citeturn45view0turn45view1turn34search0turn14search0turn29search13turn37search8 |
| PokéTCG API | High | Runtime card/set metadata cache, image URLs, search, secondary legality and price fields | JSON-native card and set objects; supports auth; searchable fields include legalities and regulation mark | Unofficial; terms say price and legality are informational only; not affiliated with Pokémon | citeturn44view0turn44view1turn44view2turn24view3 |
| entity["company","TCGplayer","collectibles marketplace"] docs and app | High for pricing/import; medium as dependency | Pricing, condition/variant normalization, collection export/import patterns, affiliate checkout | Mature scanning/export UX; pricing endpoints; condition taxonomy; marketplace conversion path | New API access is currently closed; terms restrict competing uses, pricing mixing, and scraping | citeturn43search0turn43search2turn43search10turn43search7turn24view2turn27view1 |
| entity["organization","Limitless TCG","pokemon database site"] | High for competitive modes | Meta shares, win rates, matchup matrices, decklists, playtest/tabletop utilities | Surfaces deck counts, win percentages, matchup tables, proxy, playtest, and opening-hand tools | Unofficial; use as competitive analytics layer, not as official legality source | citeturn17view2turn18view3turn38view0turn39view0 |
| entity["organization","Serebii","pokemon fan database"] | Medium/low | Human fallback for set/history lookup | Deep historical coverage and familiar card-dex workflows | No surfaced public API in the reviewed materials; treat as editorial reference, not a scrape target | citeturn7search0 |
| Community collection/deck sites | Medium | Optional import/export connectors and user-generated content | Can augment discovery, templates, and collection overlays | Unofficial and variable in quality; should never override official legality | citeturn32view0turn32view1turn30view0turn30view1 |

## Deck generation algorithms

The deck-generation problem is best modeled as a **constrained multi-objective optimization** problem over the user’s owned pool. Hard constraints include legality, inventory counts, and card-specific one-of restrictions. Soft objectives vary by mode: matchup EV, setup consistency, price cap, theme fidelity, combo assembly speed, and deck diversity. This is why a pure template engine is too weak and a pure ML system is too brittle; a practical product should compose **templates + solvers + search + simulation-based reranking**. citeturn26search4turn26search1turn25search0turn42search0

### Algorithm comparison

| Approach | What it is good for | Strengths | Weaknesses | Best role in this product | Evidence |
| --- | --- | --- | --- | --- | --- |
| Rule-based templates and archetype skeletons | Fast first-pass generation from known archetypes or precon-like structures | Explainable, deterministic, cheap, easy to constrain by owned cards | Brittle to meta shifts; weak at innovation | Best MVP starting point and fallback generator | citeturn45view1turn18view3 |
| CP-SAT / MIP solver | Enforcing legality and maximizing structured objectives under discrete constraints | Excellent for “pick counts under rules”; strong for budget caps, copy caps, archetype packages | Needs a well-designed objective; can feel rigid without search/diversity layers | Best legality-and-optimization backbone | citeturn26search0turn26search1turn26search4turn26search15 |
| Beam search / local search over legal deck neighborhoods | Improving seeded decks by swapping counts/cards | Simple to implement; good with simulator feedback | Can get trapped in local optima | Best as a post-solver refinement stage | citeturn25search0turn40search11 |
| Genetic algorithms / evolutionary search | Searching large combinatorial spaces with noisy fitness estimates | Good for discovering non-obvious synergies; naturally supports mutation and deck diversity | Expensive evaluations; can be unstable without strong constraints | Good phase-two engine for combo and rogue modes | citeturn25search2turn25search8turn41search0 |
| MAP-Elites / quality-diversity methods | Generating **many** strong but different decks rather than one local optimum | Excellent for producing deck families for different play styles and tasks | Computationally costly; requires behavior-characterization design | Best method for “give me several viable deck identities” | citeturn41search5turn42search0 |
| Supervised ranking / contextual preference models | Learning card-fit or deck-fit from historical lists and context | Learns synergy patterns from human choices; can generalize better than hand rules | Needs curated data and retraining for rotation | Best for card-package ranking and deck-completion suggestions | citeturn42search2turn25search13turn42search8 |
| RL/policy-search deck recommendation | Learning a policy that proposes decks against opponent distributions | Research shows it can outperform several baselines after training | Requires expensive training and simulator fidelity | Best later-stage research path, not MVP | citeturn25search0turn40search0 |

```mermaid
xychart-beta
    title "Illustrative MVP suitability by approach"
    x-axis ["Templates","CP-SAT/MIP","Local search","GA/QD","Supervised ML","RL policy"]
    y-axis "Relative score" 0 --> 10
    bar [9,8,8,6,5,3]
```

The chart above is a product recommendation, not a benchmark. For a real launch, the most sensible architecture is: **template seeding -> solver enforcement -> local improvement -> simulation rerank**. Quality-diversity methods and ML ranking become extremely attractive once you have enough internal telemetry and simulated match data to justify the extra complexity. The academic literature supports this sequencing: Q-DeckRec is promising but training-heavy; surrogate-assisted MAP-Elites is powerful for diverse high-performing decks; contextual ranking and generalized card representations are valuable once you want to generalize across new cards and unseen sets. citeturn25search0turn42search0turn42search2turn25search13

### Mode-specific objective presets

A strong product should expose **mode presets** rather than one opaque “best deck” button. For **competitive Standard**, optimize for legality, meta-weighted expected value, setup consistency, and owned-card utilization. For **competitive Expanded**, use the same framework but treat it as phase two because of broader historical interactions and the active banned-list surface. For **casual/theme**, add soft constraints that preserve type identity, evolution line coherence, and lower sequencing complexity. For **budget**, cap missing-card cost and minimize checkout burden. For **combo**, maximize the probability of assembling named package pieces by turn *N*. For **meta counter**, weight the matchup matrix by current field share from tournament data. Official starter-product materials help with learn-to-play and precon-like deck families, while tournament-matrix sources make counter-mode quantitatively meaningful. citeturn36search0turn36search2turn18view3turn39view0

That framing also solves the “energy ratio” problem more honestly. Pokémon does not map cleanly to a classic MTG-style mana curve; because players normally attach Energy once per turn and can play only one Supporter per turn, your scoring function should emphasize **attack-online probability by turn**, **search redundancy**, and **supporter/action economy**, not just raw Energy count. In other words, the right curve metric is “how often can this deck reliably attack on turns 2, 3, and 4 while maintaining its setup line?” rather than “how many 1-drops vs 3-drops exist?” citeturn29search0turn29search10turn29search12

## Evaluation and validation

Deck quality should be measured with a blend of **hard validity metrics**, **consistency metrics**, **matchup metrics**, and **product metrics**. At a minimum, every candidate deck should carry: legality pass/fail; owned-card utilization; missing-card count and market cost; mulligan rate; probability of opening at least one Basic; probability of finding the key setup/search line by turn 1 or 2; probability the main attacker is online by turns 2, 3, and 4; and matchup-weighted expected value against the current field. Limitless’s public play tools are especially useful because they demonstrate both opening-hand probability tooling and public matchup matrices, which are exactly the ingredients a portfolio-aware recommender needs. citeturn17view2turn39view0turn18view3

A useful internal metric layer looks like this:

| Metric | Definition | Why it matters |
| --- | --- | --- |
| Legality pass rate | Percentage of generated decks that are exportable under the selected date/format snapshot | Tells you whether your rule engine is trustworthy |
| Owned-card utilization | `owned cards used / 60` and `missing-card cost` | Lets users choose between “best deck” and “best deck I can actually sleeve today” |
| Setup consistency | Probability of opening a Basic, setup Pokémon, and/or key search card by a chosen turn | Directly reflects how often a deck does what it is supposed to do |
| Attack-online curve | Probability the primary plan becomes active by turns 2, 3, and 4 | Better fit for Pokémon than generic mana-curve language |
| Tutor/search probability | Probability of seeing either target card or one of its search/tutor enablers by a chosen turn | Essential for combo and evolution-line decks |
| Meta EV | `Σ opponent_share_i × matchup_winrate_i` | Makes “counter the current field” a concrete optimization objective |

The validation stack should have four tiers. First, **property-based tests** for rules: copy caps, one-of tags, release windows, banned cards, errata mappings, and promo legality. Second, **Monte Carlo draw simulations** to estimate setup and attack-online curves. Third, **scripted or self-play simulation** to estimate noisy fitness and matchup EV. Fourth, **human-in-the-loop validation** against public play environments and exported deck formats. Community tools help here: Limitless exposes a Tabletop play environment and integrated playtest utilities, and open-source simulators such as RyuuPlay and PTCG-sim can serve as experimentation backends. Official Pokémon materials, however, are clear enough to justify caution when using the official digital app as a gold standard for automated validation, because the surfaced official notes say the digital ruleset does not always line up with the tournament ruleset and may need temporary trials to simulate paper legality changes. citeturn17view2turn17view3turn15search5turn15search3turn34search6

This leads to an important implementation choice: **do not validate solely against the official digital client**. Use official resources for rules, a local rules engine for legality, simulation for ranking, and external clients mainly for export/import smoke tests and human QA. The migration FAQ is also useful operationally because it shows official support for text decklist export/import workflows and highlights how digital collection systems already encode copy limits and variant distinctions. citeturn35view0

## UX and architecture

A successful UX should feel like a collection manager first and an optimizer second. Users should be able to upload cards, resolve ambiguities, see format legality at a glance, ask for several deck goals, compare owned-vs-needed deltas, inspect why a deck was suggested, then edit and export it without ever losing the audit trail from source image or CSV row to final canonical card mapping. That flow is strongly supported by the patterns already visible in scanning, collection-list, deckbuilder, and collection-overlay tools across the ecosystem. citeturn27view0turn27view1turn32view0turn32view1

```mermaid
flowchart LR
    A[Upload images, CSV, plaintext, or manual entries] --> B[Card matching and print-resolution candidates]
    B --> C[Resolve ambiguous scans and duplicates]
    C --> D[Collection vault with legality and ownership counts]
    D --> E[Choose goal: Standard, Expanded, casual, budget, combo, counter]
    E --> F[Generate several candidate decks]
    F --> G[Explain rationale, strengths, risks, and missing cards]
    G --> H[Edit deck, compare variants, export, price, or buy missing cards]
    H --> I[Playtest and feed outcomes back into ranking]
```

On the UX side, the most valuable screens are: **ingestion review**, **collection dashboard**, **goal chooser**, **candidate comparison**, **deck editor**, and **explanation panel**. The ingestion review should surface confidence scores and let users correct set, foil, condition, language, and quantity. The collection dashboard should show Standard-legal vs Expanded-legal ownership. Candidate comparison should default to three to five alternatives, not one, because different users care about price, speed, originality, or matchup coverage in different proportions. And the explanation panel should always answer four questions: *Why this list? What plan is it pursuing? What cards am I missing? What would I cut first if I want to edit it?* These interaction choices follow naturally from the ambiguity and verification patterns documented by scanning and deckbuilder tools already in the market. citeturn27view1turn27view2turn32view1turn17view2

A scalable technical architecture should separate synchronous product interactions from asynchronous heavy work, especially OCR, solver search, and simulation. The backend does not need to be exotic: a TypeScript/React frontend with a Python optimization/simulation service is a very sensible split because Python integrates cleanly with OR-Tools and ML workflows, while a TypeScript API layer keeps product velocity high. A normalized relational store is more important than framework choice because the hard part is rule fidelity, not rendering. citeturn26search0turn26search1turn26search11

```mermaid
flowchart TB
    subgraph Client
        UI[Next.js or React web client]
    end

    subgraph API
        Gateway[Backend API gateway]
        Auth[Auth and billing]
    end

    subgraph Core
        Vault[Collection service + Postgres]
        Rules[Legality service + official snapshot store]
        Gen[Deck generator service]
        Explain[LLM explanation service]
        Cache[Redis cache]
    end

    subgraph Async
        Vision[Image/OCR and print-resolution workers]
        Sim[Monte Carlo and self-play workers]
        Queue[Job queue]
    end

    subgraph External
        Official[Official rules/resources and card database]
        Meta[Meta and matchup providers]
        Price[Pricing and affiliate providers]
    end

    UI --> Gateway
    Gateway --> Auth
    Gateway --> Vault
    Gateway --> Rules
    Gateway --> Gen
    Gateway --> Explain
    Gateway --> Cache

    Gateway --> Queue
    Queue --> Vision
    Queue --> Sim

    Rules --> Official
    Gen --> Vault
    Gen --> Rules
    Gen --> Meta
    Gen --> Price
    Sim --> Gen
    Explain --> Gen
```

Recommended core choices are straightforward. Use **Postgres** for canonical cards, user ownership, decklists, legality snapshots, and simulation results. Add **Redis** for card-search, legality, and price caching. Store uploads in object storage. Use a job queue for scan batches and simulations. Keep a daily job that refreshes official legality snapshots, plus an on-demand refresh when set releases, rotation announcements, or product-legality updates appear. For search and “find similar cards” features, combine exact metadata lookup with a semantic layer over card text and internal strategy notes. citeturn45view1turn45view0turn37search8turn34search0turn44view1

### OpenAI integration

Use entity["company","OpenAI","ai company"] for *explanation, orchestration, and retrieval* rather than legality itself. The Responses API supports stateful generation, built-in tools, function calling, and structured outputs; function calling lets the model query your own deck, pricing, collection, and matchup services; structured outputs are ideal for returning strictly-typed deck explanations and edit suggestions; embeddings are useful for semantic retrieval over card text, rulings, and archetype documents; and the evals tooling gives you a formal way to regression-test explanation quality and refusal behavior as prompts evolve. citeturn23view0turn22view0turn22view1turn22view3turn22view2

Concretely, the language layer should do five jobs. It should generate **natural-language deck summaries**, **card-synergy explanations**, **upgrade paths**, **matchup plans**, and a **conversational assistant** that can answer questions like “build me the cheapest legal version from what I own” or “why did you cut this Supporter?” What it should **not** do is invent legality, resolve ambiguous scans without showing alternatives, or silently override solver output. The best design is deterministic generation first, LLM narration second. citeturn23view0turn22view0turn22view1

## Market, legal, and monetization

### Competitor landscape

| Service | Collection and ingestion | Deck building and playtest | Analytics / pricing | Main gap vs the proposed product | Evidence |
| --- | --- | --- | --- | --- | --- |
| **entity["video_game","Pokémon TCG Live","digital card game app"]** | Digital collection migration; text decklists can be exported locally and copied into the Deck Editor | Official digital deck building; surfaced materials show Standard/Expanded casual play and deck-editor updates | Strong official gameplay context | Tied to digital collection, not surfaced as a physical-portfolio scanner or auto-builder from owned paper cards | citeturn35view0turn13search20turn13search17turn13search0 |
| **entity["organization","PokemonCard","pokemon deck builder site"]** | Collection mode and collection overlay | Deck builder, import/export, opening-hand test, deck templates, GLC/Pocket modes | Purchase-on-TCGplayer links; community deck/tournament pages | Good deck utility, but surfaced materials do not show full automatic portfolio-to-deck optimization with official legality authority | citeturn32view0turn32view1turn32view2 |
| **Plain Limitless utilities** | Not a portfolio scanner | Builder, playtest, proxy printer, tabletop, opening-hand calculator | Public tournament shares, win rates, matchup matrices | Best-in-class public competitive analytics, but not a portfolio-ingestion and explainable multi-goal optimizer | citeturn17view1turn17view2turn18view3turn39view0 |
| **entity["company","Collectr","tcg portfolio app"]** | AI-assisted scanning and portfolio tracking | No surfaced evidence of deep deck-construction tooling in reviewed materials | Market trends, valuations, partner/API surface | Strong portfolio UX, but surfaced focus is valuation and tracking more than deck optimization | citeturn30view0 |
| **TCGplayer app** | Scanning, manual entry, collection lists, CSV/plaintext export | No surfaced evidence of competitive deck optimization from owned pool | Market price, listed median, recent sale, seller import | Excellent ingestion and commerce bridge, but product focus is marketplace and inventory, not explainable deck generation | citeturn27view0turn27view1turn27view2turn24view4 |
| **entity["organization","Pokéllector","pokemon collection site"]** | Collection management and set tracking | Mainly collection/reference in surfaced materials | Prices and card indexing | Strong collector reference, weaker builder/optimizer story in surfaced materials | citeturn30view1turn12search5 |

The clearest strategy to outperform is to unify **three currently separate jobs**: collection ingestion, competitive optimization, and explanation. In practice, that means features such as: “build me the best legal Standard deck from what I own,” “show me the cheapest five cards that most improve this list,” “generate three decks from one binder: tournament, league-night, and kid-friendly casual,” “show me why this deck beats the current field,” and “compare my owned collection against the top five archetypes and tell me which is cheapest to finish.” None of the surfaced competitors combine those capabilities with official-rule snapshots and multi-goal optimization in one flow. citeturn27view1turn18view3turn32view0turn30view0turn30view1

### Product strategy and revenue design

A strong monetization design is **freemium plus commerce plus analytics**. The free tier should cover collection import, legality checks, and a few deck generations per week. A premium tier can unlock unlimited deck generation, matchup-aware counter mode, advanced simulations, historical legality snapshots, collaborative collection/team accounts, and richer coaching/explanation. A commerce layer can monetize missing-card fulfillment through affiliate or partner links. TCGplayer’s docs explicitly support affiliate relationships and pricing endpoints, but the operational and legal constraints around its API suggest that affiliate linking or formal partner deals are safer than assuming unrestricted programmatic data access. citeturn43search1turn43search2turn43search10turn43search0turn24view2

```mermaid
pie showData
    title "Illustrative early-stage revenue mix"
    "Subscriptions" : 55
    "Affiliate commerce" : 25
    "Pro analytics / team tools" : 15
    "Marketplace / social add-ons" : 5
```

Useful premium add-ons include: matchup labs, solver presets, historical format vaults, “one-click finish this deck” shopping flows, private club/team workspaces, and creator/social features such as public deck pages, challenge ladders, or marketplace-style deck packages. A more ambitious phase could add seller tools for stores or coaches: “optimize from sealed inventory,” “recommend budget upgrades to league players,” or “offer store-specific stock-aware deck suggestions.” The important strategic point is that monetization should reinforce the core workflow—collection to playable deck—rather than interrupt it. citeturn24view4turn30view0turn32view1

### Legal and IP constraints

Commercial risk here is unusually important. entity["company","The Pokémon Company International","franchise operator"] support states that it is not in a position to review requests to use Pokémon intellectual property and asks that projects not use it in or associate it with projects. Pokémon’s legal materials also state that content on the site should generally be assumed copyrighted. Separately, TCGplayer’s API terms prohibit a wide range of competitive uses, including building competing services from its content, combining its pricing with third-party pricing in disallowed ways, and collecting site content through automated scraping outside authorized API access. citeturn24view0turn11search2turn24view2

That combination argues for a conservative launch posture. The safest product posture is: use **original branding**, minimize trademark use to nominative references that counsel is comfortable with, avoid self-hosting copyrighted card images unless your rights are clear, prefer user-uploaded photos or provider-authorized image fields, and never build core data pipelines around scraping sites whose official pathways are limited or restricted. If the product is intended to be commercial and consumer-facing, legal review should happen before launch, not after traction. The same principle applies to third-party APIs: the PokéTCG API is operationally useful, but its own terms disclaim affiliation and treat prices and legalities as informational, so it should supplement official content rather than replace it. citeturn24view3turn44view2turn44view0

### A/B testing and KPI framework

The most valuable A/B tests are not cosmetic. They should focus on activation, trust, and conversion.

| Experiment | Control vs variant | Primary success metric | Secondary metrics |
| --- | --- | --- | --- |
| Ingestion flow | “Scan only” vs “scan + confidence review” | Portfolio-import completion rate | Correction rate, support tickets, time to first playable deck |
| Deck output count | Show 1 deck vs show 3 ranked decks | Deck acceptance rate | Edit distance after save, export rate, satisfaction score |
| Explanation style | Short rationale vs full rationale with matchup plan | Explanation helpfulness score | Regeneration rate, time in deck editor, premium conversion |
| Commerce placement | Missing-card checkout inline vs post-save | Affiliate click-through rate | Deck save rate, checkout abandonment |
| Competitive mode entry | Standard-first onboarding vs choose-any-mode onboarding | First-week retention | Deck generation count, rules-error rate |
| Premium gate | Premium after first simulation vs premium after first saved deck | Free-to-paid conversion | D30 retention, ARPU, net revenue per WAU |

For planning, the KPI dashboard should separate **product quality KPIs** from **business KPIs**. Product quality KPIs should include legality pass rate, scan ambiguity rate, deck acceptance rate, exported deck rate, playtest-start rate, and user-reported explanation trust. Business KPIs should include activation rate, D7/D30 retention, free-to-paid conversion, paid retention, affiliate attach rate, checkout conversion, ARPU, and contributor revenue per active deck builder. The most important north-star metric is not “collections uploaded”; it is **playable decks accepted from owned cards per weekly active user**. That is the clearest combined signal that the app is solving the real problem rather than just cataloging cardboard.