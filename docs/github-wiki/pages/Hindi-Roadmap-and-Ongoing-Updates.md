# आगे की योजना और काम की स्थिति

## सबसे पहले कौन सा काम होगा?

1. Identity user login/session और assertion जारी करने की design पूरी करना — [Issue #40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40)।
2. Services के बीच trust, workload authentication, tenant selection और membership revocation के नियम तय करना — [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41)।
3. Tenant membership और authorization बनाना।
4. Field Operations के लिए authenticated API process और routes जोड़ना।
5. गलत user, गलत tenant, expired identity और दूसरे customer का data access रोकने वाले negative tests जोड़ना।
6. इसके बाद Web client और actual file upload/storage पर काम करना।

## अभी खुले मुख्य issues

- [Issue #22 — Documentation programme](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/22): English और हिन्दी docs, Wiki, security और operations guidance को सही रखना।
- [Issue #40 — Identity login और session design](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40)।
- [Issue #41 — service trust और membership contract](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41)।
- [Issue #43 — Field Service & Asset Operations](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43)।
- [Issue #44 — Core Platform Foundation](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/44)।

## Status का मतलब

- **Implemented:** code मौजूद है और tests से verify हुआ है।
- **In progress:** काम चल रहा है, लेकिन पूरा होने की शर्तें अभी पूरी नहीं हुईं।
- **Planned:** आगे बनाया जाएगा; अभी implementation नहीं है।
- **Blocked:** किसी ज़रूरी decision या दूसरे काम के पूरा होने तक रुका है।

## Wiki और documents update करने का नियम

हर छोटे commit पर Wiki update करना ज़रूरी नहीं। किसी meaningful feature या PR के merge होने पर:
1. PR number, तारीख और result लिखें।
2. CI के exact-head और main verification links जोड़ें।
3. कौन सा feature बना और क्या बाकी है, साफ लिखें।
4. English और हिन्दी के संबंधित Wiki pages एक साथ update करें।
5. Root `CHANGELOG.md`, `docs/roadmap.md` और `docs/progress/daily-log.md` update करें।
6. इससे जुड़े GitHub Issues की checklist और status भी मिलाएँ।
7. English और हिन्दी sections की navigation अलग-अलग verify करें।
