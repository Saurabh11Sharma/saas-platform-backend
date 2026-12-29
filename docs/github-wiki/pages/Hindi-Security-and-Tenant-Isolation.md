# Security और tenant का data अलग रखना

## Tenant क्या होता है?

इस project में tenant का मतलब एक customer organisation है। एक ही software कई organisations इस्तेमाल कर सकती हैं। लेकिन किसी organisation का private data दूसरी organisation को नहीं दिखना चाहिए।

## अभी security में क्या बना है?

- Identity के पास अपना PostgreSQL database है।
- Identity runtime database user को सीमित permissions दी गई हैं।
- Password hash करने और verify करने के लिए Argon2id adapter है।
- Field Operations की tenant-owned tables में tenant-aware keys और forced Row-Level Security (RLS) है।
- PostgreSQL integration tests tenant isolation और database constraints जाँचते हैं।

## क्या अभी नहीं बना है?

- Public login और session/token API।
- Tenant organisation और membership system।
- Authenticated Field Operations API।
- हर business record पर user की permission जाँचने वाला पूरा authorization flow।
- Verified user identity को एक service से दूसरी service तक सुरक्षित पहुँचाने का तरीका।

इसलिए database में tenant data मौजूद होने का मतलब यह नहीं है कि उसे public API से access करना सुरक्षित है।

## सबसे ज़रूरी सुरक्षा नियम

- Client के `X-User-ID`, `X-Tenant-ID` या role headers पर भरोसा न करें। ये header user की पहचान साबित नहीं करते।
- User की पहचान verified credential या signed assertion से तय होनी चाहिए।
- Tenant का चुनाव उस verified user की current membership से होना चाहिए।
- जिस service के पास record है, permission check भी वही service करे।
- एक service को दूसरी service के database का सीधा access न दें।
- Identity, membership या permission की जानकारी न मिले तो request रोक दें (fail closed)।
- Password, password hash, token या secret को logs में न लिखें।

## RLS login नहीं है

Row-Level Security (RLS) database की एक अतिरिक्त सुरक्षा परत है। `app.tenant_id` जैसी setting अपने आप यह साबित नहीं करती कि user उस tenant का सदस्य है। इसे authentication या authorization का विकल्प न समझें।

## आगे के security decisions

- [Issue #40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40): Identity login, session और assertion जारी करने के नियम।
- [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41): services के बीच trust, tenant selection और membership freshness/revocation।
- [Issue #43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43): Field Operations की सुरक्षित API और product delivery।
- [ADR-0007](https://github.com/Saurabh11Sharma/saas-platform-backend/blob/main/docs/architecture/decisions/0007-tenant-context-and-service-authorization.md): service-level authorization का target model।

जब तक identity, membership, resource permission और cross-tenant denial tests पास नहीं होते, tenant data public नहीं होना चाहिए।
