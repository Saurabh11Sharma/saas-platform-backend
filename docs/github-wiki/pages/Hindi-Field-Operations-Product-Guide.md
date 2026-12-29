# Field Operations में क्या-क्या काम होता है?

## यह हिस्सा किस लिए है?

Field Operations किसी service company को उसके customers, sites, machines/assets और repair/service work का record रखने में मदद करता है।

इसका सामान्य काम:

Customer → Site → Asset → Service Request → Work Order → Technician → Spare Parts → Field Work → Verification → Service History

ये सभी related capabilities एक ही Field Operations bounded context में रखी गई हैं। हर entity के लिए अलग microservice नहीं बनाई गई।

## कौन से काम database में बन चुके हैं?

1. **Customer, Site और Asset Registry:** customer, उसके locations और machines का record; parent records का tenant check।
2. **Service Request:** service की माँग दर्ज करना, priority तय करना, triage करना और request cancel करना।
3. **Work Order और SLA:** request से Work Order बनाना, deadline का snapshot रखना और काम की स्थिति बदलना।
4. **Technician:** technician profile, skills/qualifications और उपलब्ध समय दर्ज करना।
5. **Assignment:** सही qualification और availability वाले technician को Work Order देना; एक ही समय पर टकराने वाली assignments रोकना।
6. **Parts Inventory:** parts catalogue, stock locations, stock receipt और adjustment; Work Order के लिए parts reserve, release या consume करना।
7. **Field Execution:** काम की checklist, technician labour entry, break घटाकर duration निकालना और evidence का metadata रखना।
8. **Verification और history:** approval या rework decision दर्ज करना; approved काम के बाद Asset की service history में entry जोड़ना।

इन workflows के लिए PostgreSQL migrations 001–007 और real database integration tests मौजूद हैं।

## Work Order कब complete हो सकता है?

Database कुछ ज़रूरी शर्तें लागू करता है:

- सभी जरूरी checklists submit होनी चाहिए।
- Labour और evidence metadata उपलब्ध होना चाहिए।
- Latest verification approve होनी चाहिए।
- Parts reservations clear होनी चाहिए।
- Technician assignment complete होनी चाहिए।

Approval और Work Order completion एक transaction में होते हैं। इससे आधा काम save होकर बाकी काम fail होने का risk कम होता है।

## अभी कौन सी चीजें नहीं बनीं?

- Field Operations का running application process या authenticated HTTP API।
- Public API से Customer, Site या Work Order data इस्तेमाल करना।
- Verified user identity, tenant membership और resource-owner authorization।
- Photo/document file का actual upload, object storage, malware scanning और secure download।
- User-facing Web workflow।

Evidence के मामले में अभी database में file की जानकारी (metadata) save होती है; actual file नहीं।

## Security क्यों ज़रूरी है?

Database में tenant ID और Row-Level Security (RLS) का उपयोग है। लेकिन इससे यह साबित नहीं होता कि request भेजने वाला user कौन है या उसे उस customer का record देखने की अनुमति है। Public API से पहले verified identity, membership और हर resource की permission check लागू होनी चाहिए।

अगली security work के लिए [Issue #40](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/40), [Issue #41](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/41) और [Issue #43](https://github.com/Saurabh11Sharma/saas-platform-backend/issues/43) देखें।
