# Architecture और project के folders

## Architecture आसान भाषा में

इस project में business logic को framework और database से अलग रखा जाता है। इससे business के नियम सीधे NestJS, PostgreSQL driver या किसी cloud provider पर निर्भर नहीं होते।

एक service के अंदर सामान्य flow:

1. **Inbound adapter:** बाहर से आने वाली request लेता है, जैसे HTTP API।
2. **Application:** तय करता है कि कौन सा business काम चलाना है।
3. **Domain:** असली business rules और उनकी जाँच रखता है।
4. **Outbound port:** बताता है कि application को बाहर की कौन सी सुविधा चाहिए, जैसे database में save करना।
5. **Infrastructure adapter:** PostgreSQL या किसी बाहरी provider से वास्तविक connection करता है।
6. **Composition root:** startup पर सही adapters को आपस में जोड़ता है।

नियम यह है कि dependency business core की तरफ जाए। Domain और Application में NestJS decorators, SQL clients या cloud SDKs नहीं होने चाहिए।

## Repository में folders

```text
apps/
  gateway/                         # API Gateway process
  services/
    identity/                       # Identity logic, PostgreSQL और Argon2id
    tenant/                         # Tenant का अभी health-only shell
    project/                        # Project का अभी health-only shell
    billing/                        # Billing का अभी health-only shell
    field-operations/               # Field Operations migrations, adapters और tests
packages/
  field-operations-domain/          # Framework-independent business logic
infra/                               # Local infrastructure और Docker config
scripts/                             # CI और database smoke tests
docs/
  architecture/                      # Architecture और ADR documents
  api/                               # API standards
  development/                        # Development setup
  field-operations/                  # Field Operations guide
  security/                           # Security documents
  progress/                           # Engineering history
  wiki/                               # Detailed Engineering Handbook
  github-wiki/                        # Public Wiki pages का source
.github/
  workflows/                          # GitHub Actions workflows
```

अभी Web, Notification और Audit के runnable applications मौजूद नहीं हैं। इन्हें planned समझें, implemented नहीं।

## Technology और framework

अभी के Node.js applications में NestJS process और HTTP boundary पर इस्तेमाल हो रहा है। इसका मतलब यह नहीं कि हर future service में NestJS ही होना चाहिए।

मुख्य नियम:

- Domain/Application को framework से स्वतंत्र रखें।
- Database और बाहरी provider का code Infrastructure में रखें।
- हर service अपना data खुद manage करे।
- नया microservice तभी बनाएँ जब ownership, security, scaling या अलग delivery की असली ज़रूरत हो।
- सिर्फ भविष्य में काम आ सकता है सोचकर Redis, RabbitMQ या नया database integrate न करें।

## Database किस service का है?

- Identity का database: `identity_db`
- Field Operations का database: `field_operations_db`
- Field Operations का schema: `field_operations`

Runtime database users को उतनी ही permission मिलनी चाहिए जितनी application को चाहिए। Schema बदलने वाली migrations अलग owner role से चलती हैं।

Field Operations में tenant-aware keys, forced Row-Level Security (RLS) और transaction-local tenant context हैं। लेकिन RLS login नहीं है और permission check का विकल्प भी नहीं है। असली user identity और membership verify करना फिर भी ज़रूरी है।

## Architecture Decisions

मुख्य technical decisions [ADR index](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/README.md) में हैं। खासकर ADR-0003 service-owned persistence, ADR-0004 Hexagonal Architecture और ADR-0007 tenant context तथा service authorization के बारे में हैं।
