# Grid Spatial Event Model Candidate

Status: active candidate — not yet roadmapped (confirmed 2026-12-11). This
candidate defines no active contract; `docs/UCODE_ARCHITECTURE.md` remains
the source of truth if anything here conflicts with it.

## Candidate

Grid may later emit bounded canonical spatial events tied to place truth.

## Durable Idea

- place truth stays in Grid records
- events describe what happened in relation to that truth
- downstream systems may react differently without redefining place identity

## Event Families

- place events
- artifact events
- proximity and handshake events
- permission and security events

## Routing

If activated, route this into `uDOS-grid` first, not `uDOS-dev`.
