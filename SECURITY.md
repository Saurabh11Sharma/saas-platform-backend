# Security Policy

## Supported scope

Security reports are welcome for vulnerabilities in the code and configuration maintained in this repository. The supported review target is the latest state of the default `main` branch. Older revisions and third-party dependencies may have different support and remediation status; identify the affected commit, release or dependency version in a report.

This repository is an evolving reference implementation. It is not a deployed service or a promise of a production support or incident-response service.

## Reporting a vulnerability

**Do not disclose suspected vulnerabilities in public GitHub issues, pull requests, discussions, or comments.** Do not include exploit details, credentials, tokens, personal data, or customer information in a public report.

1. Check whether GitHub's private vulnerability reporting option is enabled for this repository. If it is available, use the repository's **Security → Advisories → Report a vulnerability** flow to submit the report privately.
2. If private reporting is unavailable, do not publish the details. Contact the repository owner through a private channel already known to you and request a secure reporting route. Do not send sensitive details until a private route has been confirmed.
3. If no private route can be established, report only that a security issue needs a private contact route; keep technical details and proof of concept undisclosed.

A useful private report includes, where safe:

- affected path, component, commit SHA and dependency version;
- vulnerability class and security boundary affected;
- impact and realistic preconditions, including tenant or privilege scope;
- minimal reproduction steps or a non-destructive proof of concept;
- known mitigations and any relevant logs with secrets and personal data removed.

Do not access, modify, or exfiltrate another person's data; disrupt services; perform destructive testing; or test against systems you do not own or have explicit permission to assess. Use synthetic local data and disposable environments only.

## What to expect

The repository is maintained publicly, but no staffed security response team, response-time commitment, on-call coverage, or service-level agreement is established. A report may require time to triage and reproduce. Please allow maintainers to acknowledge, investigate, assess impact, and coordinate a fix before public disclosure. Do not assume that a report has been received until a private acknowledgement is provided.

The maintainers may ask for clarification, a safer reproduction, or confirmation of the affected version. Remediation and disclosure timing will be coordinated based on severity, exploitability, affected users, and availability of a safe fix. No fixed response or patch deadline is promised.

## Disclosure and credit

Please avoid public disclosure until the maintainer and reporter have agreed that users have had a reasonable opportunity to apply a fix or mitigation. Coordinate any public advisory and credit wording privately. Do not include personal information in an advisory without the person's consent.

This policy does not grant permission to perform testing outside systems and data you own or are explicitly authorized to assess.
