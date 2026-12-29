# References and Architecture Decisions

## Repository references

- [README](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/README.md)
- [Project Engineering Handbook](https://github.com/Saurabh11Sharma/saas-platform-backend/tree/main/docs/wiki)
- [Delivery Roadmap](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/roadmap.md)
- [Engineering Daily Log](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/progress/daily-log.md)
- [Field Operations Guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/field-operations/README.md)
- [Identity Persistence Guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/identity-persistence.md)
- [Codespaces Setup](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/development/codespaces.md)
- [CI/CD Guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/ci-cd.md)
- [Contributing](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/CONTRIBUTING.md)
- [Security Reporting](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/SECURITY.md)

## Architecture Decision Records

| ADR                                                                                                                                                             | Subject                                        | Status                                                         |

| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------- |

| [ADR-0001](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0001-microservices.md)                                | Microservices                                  | Accepted guidance; verify service-boundary constraints         |

| [ADR-0002](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0002-rabbitmq.md)                                     | RabbitMQ                                       | Target choice; application integration not implemented         |

| [ADR-0003](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0003-service-owned-persistence.md)                    | Service-owned persistence                      | Accepted                                                       |

| [ADR-0004](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md) | Hexagonal Architecture and adapter selection   | Accepted                                                       |

| [ADR-0005](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0005-http-api-contracts-and-error-semantics.md)       | HTTP API contracts and error semantics         | Accepted standard; public routes not yet implemented           |

| [ADR-0006](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0006-reliable-event-delivery.md)                      | Reliable event delivery                        | Target design; outbox/inbox/publisher/consumer not implemented |

| [ADR-0007](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0007-tenant-context-and-service-authorization.md)     | Tenant context and service-level authorization | Accepted target model; not implemented                         |

| [ADR-0008](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0008-opentelemetry-instrumentation.md)                | OpenTelemetry instrumentation                  | Target standard; SDKs/exporters/dashboards not implemented     |

The ADR index and full decisions are maintained under `docs/architecture/decisions/`.

## Security and engineering references

- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)
- [OWASP Microservices Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Microservices_Security_Cheat_Sheet.html)
- [OWASP Multi-Tenant Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)
- [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [NIST SP 800-63B-4](https://csrc.nist.gov/pubs/sp/800/63/B/4/final)
- [OpenAPI 3.2.1](https://spec.openapis.org/oas/v3.2.1)
- [OpenTelemetry Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/)
- [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/)
- [AWS SaaS Lens](https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/welcome.html)
- [Google SRE Workbook — Implementing SLOs](https://sre.google/workbook/implementing-slos/)

Standards are references for design and testing. The repository does not claim certification or formal conformance.
