# Project को अपने computer पर कैसे चलाएँ

## क्या-क्या चाहिए?

- Node.js 22.12.0 या उससे नया version।
- npm 11.6.2 (repository इसी version पर test होता है)।
- Docker Engine और Docker Compose।
- Git और repository का access।

GitHub Codespaces इस्तेमाल करने के लिए [Codespaces guide](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/development/codespaces.md) देखें।

## 1. Repository लें और packages install करें

Repository के root folder में terminal खोलें:

```bash
git clone https://github.com/Saurabh11Sharma/saas-platform-backend.git
cd saas-platform-backend
npm ci --no-audit --no-fund
```

## 2. Code checks चलाएँ

```bash
npm run format:check
npm run typecheck
npm run build
npm test
npm audit --audit-level=high
```

इन commands से formatting, TypeScript checks, build, tests और high-severity dependency vulnerabilities जाँची जाती हैं।

## 3. Local Docker environment चलाएँ

```bash
docker compose config --quiet
docker compose up --detach --build --wait --wait-timeout 240
```

इसके बाद PostgreSQL integration checks और Compose smoke चलाएँ:

```bash
bash scripts/ci/smoke-postgres-identity-isolation.sh
bash scripts/ci/smoke-postgres-identity-repository.sh
bash scripts/ci/smoke-postgres-field-operations.sh
npm run smoke:compose
```

काम पूरा होने पर:

```bash
docker compose down
```

**सावधानी:** `docker compose down --volumes` चलाने से local database volumes delete हो सकते हैं। इसे तभी चलाएँ जब local data हटाना आपका इरादा हो।

## 4. Services की readiness जाँचें

Identity database की local settings के साथ PostgreSQL शुरू करें:

```bash
docker compose up --detach --wait --wait-timeout 120 postgres

IDENTITY_DB_HOST=127.0.0.1 \
IDENTITY_DB_PORT=5432 \
IDENTITY_DB_NAME=identity_db \
IDENTITY_DB_USER=identity_app \
IDENTITY_DB_PASSWORD=change_me_for_local_development \
IDENTITY_DB_SSL=false \
npm run smoke:services

docker compose down
```

ये default passwords सिर्फ disposable local development के लिए हैं। इन्हें shared या production environment में कभी न रखें।

## 5. कुछ उपयोगी commands

- `npm run dev:gateway` — API Gateway चलाएँ।
- `npm run dev:identity` — Identity process चलाएँ।
- `npm run dev:tenant` — Tenant shell चलाएँ।
- `npm run dev:project` — Project shell चलाएँ।
- `npm run dev:billing` — Billing shell चलाएँ।
- `npm run smoke:services` — services और gateway readiness check करें।
- `npm run smoke:compose` — Docker Compose environment check करें।

## अभी क्या नहीं चल सकता?

Field Operations का database और business logic मौजूद है, लेकिन उसका running application process और public HTTP API अभी नहीं है। Public login/session और user-facing Web application भी अभी उपलब्ध नहीं हैं।

