# Project Overview

## Purpose

The SaaS Platform is a public, evolving reference implementation for a secure multi-tenant SaaS system. Its purpose is to demonstrate how product capabilities, service boundaries, business rules, persistence, security and operational engineering fit together in a maintainable codebase.

The initial product vertical is **Field Service & Asset Operations**. The goal is to support a connected journey from customer/site/asset management through service requests, SLA-backed work, qualified technician scheduling, spare-parts handling, verified field execution and asset service history.

## Core principles

- **Capability-first design:** organize code around business capabilities and bounded contexts, not technology layers alone.
- **DDD and Hexagonal Architecture:** keep domain and application rules independent of HTTP frameworks, database drivers and vendor SDKs.
- **Service-owned data:** a service owns its persistence and does not read or write another service's database.
- **Explicit technology choices:** NestJS is used at current Node.js process and HTTP boundaries, but is not a mandatory framework for every future capability.
- **Security by boundary:** identity, tenant membership and resource authorization are separate controls. Never trust a client-supplied tenant, user or role header.
- **Evidence-based status:** packages, containers, interfaces and design documents do not count as implemented capabilities without working behavior and tests.
- **Just-in-time infrastructure:** add a broker, cache, database or service only when a real use case requires it.

## Current maturity

### Implemented and CI verified

- API Gateway health/readiness aggregation.
- Identity registration domain/application foundation.
- Identity-owned PostgreSQL persistence and least-privileged runtime access.
- Argon2id password-hashing and verification adapter.
- Field Operations Registry: Customer, Site and Asset.
- Service Requests, SLA-backed Work Orders, technicians, qualifications, availability and conflict-safe assignments.
- Tenant-scoped parts inventory, receipts/adjustments, Work Order reservations, release/consumption and stock movement history.
- Field execution: versioned checklists, rework, technician labour, evidence metadata, immutable verification decisions and Asset service history.
- Node 22.12.0 / Node 26 quality matrix and Docker Compose build/runtime CI.

### Not implemented yet

- Public registration/login/session and refresh-token flows.
- Tenant organization/membership lifecycle and authorization.
- Authenticated inbound Field Operations process/API.
- Public tenant-data endpoints or connected web client.
- Binary evidence upload, object storage, malware scanning or secure downloads.
- Production cloud deployment, infrastructure-as-code and production operations tooling.

## Current release gates

Issues [#40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40) and [#41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41) define Identity's user-authentication/session decisions and the separate workload/principal/membership trust contract. Issue [#43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43) tracks the flagship Field Operations journey; [#44](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/44) tracks just-in-time reusable platform foundations.

No public tenant data should be exposed until verified identity, current membership, resource-owner authorization and negative cross-tenant tests are in place.
