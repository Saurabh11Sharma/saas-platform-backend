# प्रोजेक्ट का परिचय

## यह project क्या है?

SaaS Platform एक backend project है जिसमें सुरक्षित multi-tenant software बनाने के तरीके दिखाए जाते हैं। इसका उद्देश्य सिर्फ code लिखना नहीं है। इसमें business rules, architecture, database, security, testing और आगे deployment की तैयारी को साथ लेकर चलना है।

Multi-tenant का मतलब है कि एक ही software कई customer organisations इस्तेमाल कर सकें, लेकिन हर organisation का private data अलग और सुरक्षित रहे।

## पहला product area

इस project का पहला मुख्य हिस्सा **Field Service & Asset Operations** है। इसका काम किसी service company के customers, sites और machines/assets का record रखना और service work को manage करना है।

एक सामान्य काम का रास्ता ऐसा है:

Customer → Site → Asset → Service Request → Work Order → Technician → Spare Parts → Field Work → Verification → Service History

## हम कौन से नियम मानते हैं?

- **Business पहले:** code का design असली business काम और नियमों के हिसाब से होना चाहिए।
- **DDD:** Domain-Driven Design में software को business के हिस्सों और उनके नियमों के अनुसार बाँटा जाता है।
- **Hexagonal Architecture:** business rules को framework, database और बाहरी services से अलग रखा जाता है।
- **Service-owned data:** हर service अपने database की मालिक होती है। दूसरी service सीधे उसका database नहीं पढ़ती।
- **Security पहले:** user की पहचान, organisation की membership और किसी record पर permission — ये तीन अलग बातें हैं।
- **सही status:** कोई folder, package या design document बन जाने से feature पूरा नहीं माना जाता। काम और tests भी होने चाहिए।

## अभी क्या बन चुका है?

- API Gateway के health और readiness checks।
- Identity में registration का domain और application logic।
- Identity का अपना PostgreSQL database और repository integration tests।
- Password को सुरक्षित रखने और verify करने के लिए Argon2id adapter।
- Field Operations में Customer, Site और Asset Registry।
- Service Requests और SLA के साथ Work Orders।
- Technician profiles, skills, availability और conflict-safe assignments।
- Spare parts की inventory, stock receipt/adjustment और Work Order reservations।
- Checklists, technician labour, evidence का metadata, approval/rework और Asset service history।
- Node.js 22.12.0 और Node 26 पर CI checks तथा Docker Compose runtime checks।

## अभी क्या बाकी है?

- User के लिए public registration/login/session API।
- Tenant organisation और membership का पूरा system।
- Field Operations का running application process और authenticated API।
- Public tenant-data endpoints और user-facing Web application।
- Photo/document evidence की actual file upload, object storage और malware scanning।
- Cloud infrastructure और production deployment।

**ध्यान दें:** Field Operations का database workflow बना है, लेकिन अभी public API नहीं है जिससे user इस data को इस्तेमाल कर सके। Identity में password hashing है, पर public login और session system अभी नहीं है।

## आगे का ज़रूरी काम

Issue [#40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40) Identity login और session की design तय करता है। Issue [#41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41) services के बीच भरोसे और tenant membership के नियम तय करता है। Issue [#43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43) Field Operations की product delivery track करता है। Issue [#44](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/44) उन common foundations को track करता है जिनकी product को सच में ज़रूरत है।

जब तक verified identity, current membership और resource-level permission लागू होकर tests में साबित नहीं होते, tenant का private data public API से नहीं दिखाना है।
