# Contributing

Thank you for helping improve the SaaS Platform reference implementation.

Start with the [Project Engineering Wiki](docs/wiki/README.md), especially the [technology policy](docs/wiki/technology-and-portability.md), [coding standards](docs/wiki/coding-and-engineering-standards.md), [testing strategy](docs/wiki/testing-and-quality.md), and [project delivery workflow](docs/wiki/project-management-and-delivery.md).

## Essential rules

1. Keep Domain and Application independent from frameworks, database drivers, broker/cloud SDKs, and vendor APIs.
2. Add application-owned ports only for real capabilities required by a use case.
3. Implement provider-specific behavior in Infrastructure and wire it in the owning service composition root.
4. Never access another service's database directly.
5. Add tests at the layer that proves the behavior: unit, provider integration, contract/conformance, or end-to-end.
6. Never commit secrets, credentials, real customer data, or production dumps.
7. Update the relevant handbook page, ADR, roadmap, and daily log when the change alters architecture or verified status.
8. Do not claim completion until exact-head CI and applicable integration evidence pass.

## Pull request expectations

A pull request should explain the problem, scope, design, acceptance criteria, test evidence, security/privacy implications, data/API/event compatibility, operational impact, and rollback. Keep changes focused and preserve backward compatibility unless a reviewed migration says otherwise.

Run the checks in [Testing and Quality](docs/wiki/testing-and-quality.md). CI must pass before merge.

## Security reports

Do not report suspected vulnerabilities in public issues or pull requests. Follow the private process in [SECURITY.md](SECURITY.md).
