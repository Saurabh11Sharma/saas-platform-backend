# अब तक का काम और release की स्थिति

## Version और release का मतलब

29 दिसम्बर 2026 तक:
- GitHub पर कोई formal Release प्रकाशित नहीं हुआ है।
- कोई semantic version tag जैसे `v0.1.0` या `v1.0.0` नहीं है।
- Project अभी pre-release development में है।
- Repository 12 नवम्बर 2026 को शुरू हुई थी।
- PR #52 merge होने के बाद verified history में 108 reachable commits और 45 merged pull requests हैं।

इसलिए package के अंदर दिखने वाले version number को official product release न समझें। असली release तभी होगा जब reviewed release candidate, tests, security और deployment readiness पूरी हों और release tag बनाया जाए।

## मुख्य milestones

### 12–28 नवम्बर: project और Identity की शुरुआत
- npm workspaces के साथ monorepo शुरू हुआ।
- CI quality checks और Docker Compose setup बनाया गया।
- Identity registration logic और input/password validation बेहतर किए गए।
- Gateway health और readiness checks मजबूत किए गए।

### 10–11 दिसम्बर: database और engineering standards
- Identity के लिए अपना PostgreSQL database, migration और repository integration बनाया गया।
- Hexagonal Architecture और technology portability के rules लिखे गए।
- Argon2id password hashing adapter जोड़ा गया।
- Security threat model, HTTP API standards और backup/recovery guides जोड़ी गईं।

### 15–26 दिसम्बर: security और operations
- Release readiness और service ownership records जोड़े गए।
- Tenant authorization और reliable event delivery की design लिखी गई।
- Vulnerability reporting और OpenTelemetry की guidance जोड़ी गई।

### 28–29 दिसम्बर: Field Operations
- Customer, Site और Asset Registry।
- Service Requests, SLA Work Orders और technician assignments।
- Parts inventory और reservations।
- Checklists, labour, evidence metadata, verification और Asset service history।

### 29 दिसम्बर: documentation और हिन्दी section
- English GitHub Wiki के नौ pages प्रकाशित किए गए।
- Wiki pages को repository से अपने आप sync करने वाला GitHub Actions workflow बनाया गया।
- सरल हिन्दी के लिए अलग landing page, आठ हिन्दी guides और अलग sidebar section जोड़ा गया।
- English और हिन्दी articles को अलग रखा गया; केवल language चुनने के लिए अलग entry point दिया गया।
- Changelog और roadmap को repository की latest history से मिलाया गया।

इस update का PR [#53](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/53) है। इसके merge होने के बाद कुल history 108 commits और 45 merged PRs की होगी।

## सभी PR की पूरी सूची

सभी merged pull requests की तारीख और विवरण English [Release History and Changelog](Release-History-and-Changelog) page और repository के [CHANGELOG.md](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/CHANGELOG.md) में दिए गए हैं।

## आगे से इतिहास कैसे update होगा?

हर महत्वपूर्ण काम merge होने पर:
1. PR number, तारीख और result लिखें।
2. Exact-head CI और main verification links जोड़ें।
3. कौन सा feature बना और क्या बाकी है, साफ लिखें।
4. English और हिन्दी के संबंधित Wiki pages एक साथ update करें।
5. Root `CHANGELOG.md`, `docs/roadmap.md` और `docs/progress/daily-log.md` update करें।
6. इससे जुड़े GitHub Issues की checklist और status भी मिलाएँ।
7. Official release tag बने बिना नया version number न लिखें।
