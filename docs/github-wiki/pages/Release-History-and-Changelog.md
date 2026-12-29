# Release History and Changelog

## Version status

As of **29 December 2026**:

- GitHub Releases: **none published**.
- Git tags: **none found**.
- Semantic versions: **none published**.
- Repository history: created **12 November 2026**; 105 reachable commits through 29 December 2026.
- Merged pull requests in the verified history: **42**.

The project is still in pre-release development. No `v0.1.0` or `v1.0.0` should be inferred from the package's internal version fields. See the repository [CHANGELOG.md](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/CHANGELOG.md).

## Milestone summary

### 12–28 November — monorepo, CI and Identity groundwork

- Initialized the npm-workspace monorepo and reproducible CI quality gates.
- Containerized the initial processes and validated Docker Compose.
- Built the Identity registration use case and progressively hardened input validation, password policy and Unicode handling.
- Added database-role isolation and tightened Gateway health/readiness contracts.

### 10–11 December — persistence and engineering standards

- Added Identity-owned PostgreSQL persistence, migration and real repository integration tests.
- Established the engineering handbook and technology-portability guidance.
- Added the bounded Argon2id password-hashing adapter.
- Added the Identity account-lifecycle threat model, HTTP API contract standards, reliable-event delivery guidance and local backup/recovery runbook.

### 15–26 December — delivery and security governance

- Added release-readiness, service-ownership/handoff and progress-record templates.
- Consolidated asynchronous delivery and tenant authorization guidance.
- Added the private vulnerability reporting policy and OpenTelemetry instrumentation boundary.

### 28–29 December — Field Service & Asset Operations

- Merged the Customer/Site/Asset Registry.
- Merged Service Requests, SLA Work Orders, technician profiles/assignments and conflict-safe scheduling.
- Merged tenant-scoped parts inventory and transactional reservations.
- Merged versioned checklists, labour, evidence metadata, verification and Asset service history.
- Aligned the roadmap, Field Operations guide, wiki snapshot and daily log.

## Complete merged PR index

|                                                                      PR | Date merged | Summary                                                    |

| ----------------------------------------------------------------------: | :---------- | ---------------------------------------------------------- |

|   [#2](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/2) | 2026-11-13  | CI quality gates and documentation                         |

|   [#3](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/3) | 2026-11-13  | Containerization and Compose runtime                       |

|   [#4](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/4) | 2026-11-14  | Engineering increment                                      |

|   [#5](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/5) | 2026-11-15  | Identity registration use case                             |

|   [#6](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/6) | 2026-11-16  | Gateway health timeout and Identity handoff                |

|   [#7](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/7) | 2026-11-17  | Identity registration command validation                   |

|   [#8](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/8) | 2026-11-18  | Identity PostgreSQL role isolation                         |

|   [#9](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/9) | 2026-11-19  | Registration input shape validation                        |

| [#10](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/10) | 2026-11-20  | Registration data-property validation                      |

| [#11](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/11) | 2026-11-21  | Identity password policy                                   |

| [#12](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/12) | 2026-11-22  | Password Unicode validation                                |

| [#13](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/13) | 2026-11-23  | Gateway readiness contract                                 |

| [#14](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/14) | 2026-11-24  | Engineering increment                                      |

| [#15](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/15) | 2026-11-25  | Engineering increment                                      |

| [#16](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/16) | 2026-11-26  | Engineering increment                                      |

| [#17](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/17) | 2026-11-27  | Engineering increment                                      |

| [#18](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/18) | 2026-11-28  | Engineering increment                                      |

| [#19](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/19) | 2026-12-03  | Engineering increment                                      |

| [#20](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/20) | 2026-12-10  | Identity PostgreSQL persistence                            |

| [#23](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/23) | 2026-12-10  | Identity persistence documentation                         |

| [#24](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/24) | 2026-12-11  | Engineering handbook and portability                       |

| [#25](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/25) | 2026-12-11  | Argon2id password hashing adapter                          |

| [#26](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/26) | 2026-12-11  | Credential status documentation                            |

| [#27](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/27) | 2026-12-11  | Identity lifecycle threat model                            |

| [#28](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/28) | 2026-12-11  | HTTP API contract standards                                |

| [#29](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/29) | 2026-12-11  | Reliable event delivery guidance                           |

| [#30](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/30) | 2026-12-11  | Backup and recovery runbook                                |

| [#31](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/31) | 2026-12-15  | Release-readiness guidance                                 |

| [#32](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/32) | 2026-12-16  | Release record template                                    |

| [#33](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/33) | 2026-12-17  | Service ownership and handoff                              |

| [#34](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/34) | 2026-12-18  | Asynchronous delivery roadmap                              |

| [#35](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/35) | 2026-12-19  | Tenant authorization boundary                              |

| [#36](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/36) | 2026-12-20  | Private vulnerability reporting policy                     |

| [#37](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/37) | 2026-12-22  | Operational review record                                  |

| [#38](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/38) | 2026-12-24  | Quality review record                                      |

| [#39](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/39) | 2026-12-26  | OpenTelemetry instrumentation boundary                     |

| [#42](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/42) | 2026-12-28  | Customer/Site/Asset Registry                               |

| [#45](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/45) | 2026-12-28  | Service Requests, Work Orders, technicians and assignments |

| [#46](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/46) | 2026-12-28  | Parts inventory and reservations                           |

| [#47](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/47) | 2026-12-28  | Field Operations documentation alignment                   |

| [#49](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/49) | 2026-12-29  | Field Execution and verified completion                    |

| [#50](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/50) | 2026-12-29  | Field Operations roadmap/documentation alignment           |

For the chronological engineering log, use [daily-log.md](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/progress/daily-log.md). It records implementation decisions, test evidence, and handoffs beyond the merged-PR index.
