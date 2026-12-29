# अब तक का काम और release की स्थिति

## Version और release का मतलब

29 दिसम्बर 2026 तक GitHub पर कोई formal Release प्रकाशित नहीं हुआ है। `v0.1.0` या `v1.0.0` जैसा कोई semantic version tag भी नहीं है। Project अभी pre-release development में है।

Repository 12 नवम्बर 2026 को शुरू हुई थी। Main की verified history में 109 reachable commits और 46 merged pull requests हैं (PR #54 तक)।

Package के अंदर दिखने वाले version number को official product release न समझें। असली release तभी होगा जब reviewed release candidate, tests, security और deployment readiness पूरी हों और release tag बनाया जाए।

## मुख्य milestones

### 12–28 नवम्बर: project और Identity की शुरुआत

इस समय npm workspaces के साथ monorepo शुरू हुआ। CI quality checks और Docker Compose setup बनाया गया। Identity registration logic और input/password validation बेहतर किए गए। Gateway health और readiness checks मजबूत किए गए।

### 10–11 दिसम्बर: database और engineering standards

Identity के लिए अपना PostgreSQL database, migration और repository integration बनाया गया। Hexagonal Architecture और technology portability के नियम लिखे गए। Argon2id password hashing adapter जोड़ा गया। Security threat model, HTTP API standards और backup/recovery guides भी जोड़ी गईं।

### 15–26 दिसम्बर: security और operations

Release readiness और service ownership records जोड़े गए। Tenant authorization और reliable event delivery की design लिखी गई। Vulnerability reporting और OpenTelemetry की guidance जोड़ी गई।

### 28–29 दिसम्बर: Field Operations

Customer, Site और Asset Registry बनाई गई। Service Requests, SLA Work Orders और technician assignments जोड़े गए। Parts inventory और reservations का काम पूरा हुआ। Checklists, labour, evidence metadata, verification और Asset service history भी जोड़ी गई।

### 29 दिसम्बर: documentation और हिन्दी section

पहले चरण में Wiki के परिचय और तकनीकी pages प्रकाशित किए गए। Wiki pages को repository से अपने आप sync करने वाला GitHub Actions workflow बनाया गया। सरल हिन्दी के लिए अलग landing page, आठ हिन्दी guides और अलग sidebar section जोड़ा गया। हिन्दी के लेखों के लिए अलग मुख्य पृष्ठ और अलग menu बनाया गया। Changelog और roadmap को repository की नई history से मिलाया गया।

इस हिन्दी edition को PR [#53](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/53) में merge किया गया। Wiki publisher run #3 ने सभी 18 pages और sidebar को सफलतापूर्वक publish किया। PR [#54](https://github.com/Saurabh11Sharma/saas-platform-backend/pull/54) ने इस publication के बाद repository history को update किया।

## सभी PR की पूरी सूची

सभी merged pull requests की तारीख और जानकारी repository के [Merged Pull Requests](https://github.com/Saurabh11Sharma/saas-platform-backend/pulls?q=is%3Apr+is%3Amerged) पृष्ठ पर देखें।

## आगे से इतिहास कैसे update होगा?

**काम का record:** हर महत्वपूर्ण PR merge होने पर उसका number, तारीख और result लिखें।

**CI का record:** Exact-head CI और main branch verification के links जोड़ें।

**बनी हुई सुविधा:** क्या बना है और क्या बाकी है, दोनों साफ लिखें।

**दोनों भाषाओं के लेख:** एक ही product change के लिए संबंधित हिन्दी और दूसरी भाषा के Wiki लेख साथ में update करें।

**Repository documents:** Root `CHANGELOG.md`, `docs/roadmap.md` और `docs/progress/daily-log.md` update करें।

**GitHub Issues:** इससे जुड़े Issues की checklist और status भी मिलाएँ।

**Release version:** Official release tag बने बिना नया version number न लिखें।
