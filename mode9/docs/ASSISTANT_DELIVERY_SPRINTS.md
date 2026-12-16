# uCode+ assistant delivery sprints

## Ownership and coordination

uCode+ owns this delivery plan, the OpenRouter extension contract and its provider-specific implementation. uCore owns OK Assistant, profile and secret storage, and server-side policy enforcement. uFlow owns authorised runs and receipts. uCode owns the BBC BASIC interpreter, terminal transport and capability reporting. Keep local uCode Assist independent of OK Assistant. Land cross-repository work as coordinated patches in the owning repos.

The Antigravity coordinator reads ~/Code/AGENTS.md and this plan, records the commit and dirty state of uCodePlus, uCore and uCode, and assigns disjoint files or worktrees. Give each sub-agent this entire plan and their acceptance gate. Use invoke_subagent when the installed environment exposes it. Return each lane's diff, commands, outcomes and blockers to Codex. Label mocked, live, offline and browser evidence separately.

## Sprint 0 · Scout and freeze contracts

**Owner:** Gap analyst. **Depends on:** Checkout access.

> Trace an existing OK Assistant local request and the existing uCore OpenRouter provider and pricing services. Inventory the current aliases, secret store, profile preferences, request routing, budget tracking and BBC BASIC transport. Report each gap with path, reproduction, priority, proposed fix and owning repo. Verify provider contract details against the references below. Return proposed interfaces and file ownership before shared code changes.

Reuse uCore's existing provider router, model pricing and secrets mechanisms where they fit. Freeze selectors using explicit provider plus model ID, an injectable transport, and the usage receipt schema. Record whether the prototype needs any genuinely new persisted data and its lifecycle. Avoid a duplicate provider client, secret store or configuration tree.

## Sprint 1A · Offline OK Assistant

**Owner:** Local assistant agent. **Depends on:** Sprint 0. Runs alongside 1B and 2.

> Deliver Format Smith through the existing OK Assistant path first. Verify Markdown rendering, fidelity to source facts and local inference without network after setup. Add the remaining Qwen-based specialist prompts and explicit selection once that path works. Return a 20-case Concierge routing evaluation and recovery checks.

Roster: Format Smith (`format-smith`) formats Markdown, Quick Scribe (`quill`) drafts scripts, Data Refiner (`refiner`) cleans and labels inferred data, Muse (`muse`) drafts prose, Archivist (`archivist`) suggests classification, Forge (`forge`) drafts design and production steps, and Concierge (`udos`) routes to an allowlisted specialist or asks one focused question. Verify at least 18 of 20 routing cases and test unknown routes separately. Verify missing models, timeout and invalid output with input retained. Generated code and proposed actions remain drafts until explicitly invoked through their owning workflow.

## Sprint 1B · Independent uCode Assist

**Owner:** uCode Assist agent. **Depends on:** Sprint 0.

> Create Modelfile.ucode-assist in the owning repository, use the exact parameters below, and qualify deliberate selection independently of OK Assistant. Run ollama create, ollama run and loopback /api/generate. Record tag, cold and warm latency, memory, offline operation after setup and fallback wording.

```dockerfile
FROM qwen2.5:0.5b
PARAMETER temperature 0.2
PARAMETER num_ctx 2048
PARAMETER repeat_penalty 1.05
SYSTEM """
You are uCode Assist, a minimal coding helper for the uDOS Project's uCode environment.
Answer with short, direct code snippets or one-line explanations.
When code is requested, return only code. Brief comments are allowed.
Prefer BBC BASIC syntax for clearly BASIC-related requests.
If unsure, respond exactly: "Check uCode+ for this."
"""
```

Keep model setup in the existing Ollama installation and verify the base tag and licence before distribution.

## Sprint 2 · BBC BASIC qualification

**Owner:** Runtime agent. **Depends on:** Sprint 0. Independent of model output.

> Identify the actual interpreter dialect, version and transport. Extend the existing runtime harness through the normal uCode entry point. Check recognition, minimal function and applicable invalid inputs. Use a disposable directory for file and star operations. Record per-command results and fix confirmed P0 blockers.

| Priority | Commands |
| --- | --- |
| P0 | RUN, LIST, NEW, OLD, RENUMBER, FOR/NEXT, REPEAT/UNTIL, IF/THEN, GOTO, GOSUB, LET, DIM, READ, DATA, RESTORE, CLEAR |
| P1 | LEFT$, MID$, RIGHT$, STRING$, STR$, VAL, ABS, SIN, COS, RND, LOG, OPENIN, OPENOUT, OPENUP, CLOSE#, PRINT#, INPUT#, PRINT, VDU, CLS, COLOUR, TAB |
| P2 | *DIR, *DELETE, *RENAME, *EXEC, *FLOAT, ON ERROR, REPORT, TRACE |

Roll out after all P0 recognition and functional checks pass and at least 80% of the declared P1 checks pass. Include unsupported P1 cases in the denominator. Record P2 gaps. Update the uCode help and capability reporting with verified results.

## Sprint 3 · OpenRouter and budget enforcement

**Owners:** Provider and budget agents. **Depends on:** Sprint 0. Agree on the receipt contract before parallel edits.

> Implement the uCode+ OpenRouter extension through the existing uCore provider boundary. Reuse the server-side transport and secret store. Add policy checks, mocked transport tests and budget enforcement before exposing paid requests in OK Assistant. Return implementation and rollback notes.

- Use OpenAI-compatible chat completions at `https://openrouter.ai/api/v1/chat/completions`. Validate a nonempty OpenRouter secret before constructing the client and pass it explicitly. Environment-based setup uses `OPENROUTER_API_KEY`. Keep keys out of runtime configuration, frontend responses and logs. Keep management credentials out of the inference path. If a config schema is needed, extend the existing profile or extension settings with enablement, allowed model IDs, privacy constraints, spending caps and fallback preference.
- Resolve paid and free models from a refreshed catalogue and approved allowlist. Cache prices with a timestamp and require a valid estimate before paid admission. Treat representative Meta, OpenAI and Gemini model IDs as candidates to verify, including terms and availability. A free cloud request still requires consent. Keep dynamic model routing and paid substitution disabled for the pilot.
- Before sending, show the cloud destination, selected context and estimated cost in USD. Estimate using input and bounded output under approved pricing, with unknown or extra billable dimensions accounted for or excluded from the pilot. Use decimal money arithmetic. Require confirmation for premium calls, bound token and concurrency limits, and reserve capacity atomically against per-request and per-period budgets before network dispatch. Provider price caps and dedicated OpenRouter key limits add independent controls. Display local allowance and provider key allowance separately.
- Settle against reported usage and cost, including the final streaming receipt when available. Store request/generation ID, requested and resolved model, usage, price snapshot, estimate, charged amount, status and timing. Reconcile incomplete requests by generation ID where supported. Keep uncertain reservations pending until reconciled and prevent duplicate settlement. Retain receipt metadata with existing ownership and retention policy.
- Enforce egress policy before request construction. Send explicitly selected context, apply approved provider data-collection and retention controls, and refuse requests that cannot meet policy. Show plain-language distinctions between local, free cloud and paid cloud.

## Sprint 4 · Selector, recovery and verification

**Owners:** UX agent and independent verifier. **Depends on:** Sprint 3 and the local invocation contract.

> Wire an explicit Local / OpenRouter choice into existing OK Assistant UI and CLI surfaces. Show prices, limits, estimates, confirmation and final receipts. Test incrementally streamed content, interrupted streams, recovery copy and local fallback. Return a screen-by-screen walkthrough and evidence matrix.

| Failure | Behaviour |
| --- | --- |
| Missing key or 401 | Stop and link to credential setup. Keep the draft. |
| 402 or budget rejection | Explain whether provider credits or a local limit blocked the call. Offer local or explicitly selected eligible free cloud inference. |
| Unknown model or policy denial | Refresh eligible choices and explain the constraint. |
| 429 or transient service error | Honour Retry-After within a bounded deadline and retry only a clearly rejected attempt. Check budget before each new dispatch. |
| Timeout or interrupted stream | Keep partial output and reconcile the receipt. Avoid automatic replay when acceptance or billing is uncertain. |
| Cloud unavailable | Offer the configured local model. If previously authorised, announce the switch and record the fallback. Local requests never escalate to cloud implicitly. |

Mock missing key with an unrelated OpenAI key present, status handling, stream termination, concurrent reservations, stale and missing pricing, duplicate settlement, cancelled requests and fallback consent. Verify no network call on denied admission. Run live calls only with an authorised dedicated key and an agreed cap. Start with an approved free model, then run one bounded paid call and compare the receipt to OpenRouter activity. Confirm the offline Ollama and BBC BASIC paths independently.

## Release gate

Codex reviews the gap report, integrates patches in dependency order and records commit IDs across repos. Ship local assistance and BASIC once their respective gates pass. Enable the cloud extension only after the provider, budget and recovery gates pass. Return setup, rollback, test commands, receipts from authorised live smoke tests, and any unresolved blocker.

## OpenRouter references checked during the scout

- [Chat completions](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request)
- [Pricing and credit fees](https://openrouter.ai/pricing)
- [Current key usage and allowance](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key)
- [Key spend controls](https://openrouter.ai/blog/tutorials/team-spend-controls-setup/)
- [Provider routing, price and privacy controls](https://openrouter.ai/blog/insights/model-routing/)
- [Free model catalogue](https://openrouter.ai/collections/free-models/)

Provider controls and model availability can change. Verify the live configuration during qualification.
