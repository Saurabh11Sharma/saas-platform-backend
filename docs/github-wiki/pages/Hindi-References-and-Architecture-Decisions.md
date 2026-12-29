# ज़रूरी links और architecture decisions

## Project documents

- [Repository README](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/README.md)
- [Detailed Project Engineering Handbook](https://github.com/Saurabh11Sharma/saas-platform-backend/tree/main/docs/wiki)
- [Delivery Roadmap](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/roadmap.md)
- [Engineering Daily Log](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/progress/daily-log.md)
- [Field Operations technical guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/field-operations/README.md)
- [Identity PostgreSQL guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/identity-persistence.md)
- [Codespaces setup](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/development/codespaces.md)
- [CI/CD guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/ci-cd.md)
- [Contribution rules](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/CONTRIBUTING.md)
- [Security reporting](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/SECURITY.md)

## Architecture Decision Records

ADR एक ऐसा document है जिसमें कोई बड़ा technical decision, उसके कारण, दूसरे options और उसके असर लिखे जाते हैं।

- [ADR-0001 — Microservices](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0001-microservices.md): services कब अलग रखनी चाहिए।
- [ADR-0002 — RabbitMQ](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0002-rabbitmq.md): messaging के लिए चुना गया target विकल्प; application integration अभी नहीं।
- [ADR-0003 — Service-owned persistence](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0003-service-owned-persistence.md): हर service अपने data की मालिक।
- [ADR-0004 — Hexagonal Architecture](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0004-hexagonal-architecture-and-adapter-selection.md): business rules को technology से अलग रखना।
- [ADR-0005 — HTTP API contracts](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0005-http-api-contracts-and-error-semantics.md): API versioning और error format के नियम।
- [ADR-0006 — Reliable event delivery](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0006-reliable-event-delivery.md): future messages को भरोसे के साथ भेजने के नियम; application implementation अभी नहीं।
- [ADR-0007 — Tenant context and authorization](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0007-tenant-context-and-service-authorization.md): tenant और resource permission की सुरक्षा।
- [ADR-0008 — OpenTelemetry](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0008-opentelemetry-instrumentation.md): logs, metrics और traces की target guidance; implementation अभी नहीं।

## Security और engineering references

- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)
- [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP Multi-Tenant Security](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html)
- [NIST Digital Identity Guidelines](https://csrc.nist.gov/pubs/sp/800/63/B/4/final)
- [OpenAPI Specification](https://spec.openapis.org/oas/v3.2.1)
- [OpenTelemetry](https://opentelemetry.io/docs/specs/semconv/)
- [AWS Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/)

ये documents सीखने और design के references हैं। इन्हें formal certification या compliance का दावा न समझें।
