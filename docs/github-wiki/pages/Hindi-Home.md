# SaaS Platform — सरल हिन्दी

यह हिस्सा उन पाठकों के लिए है जो project को आसान हिन्दी में समझना चाहते हैं। यहाँ हर guide हिन्दी में अलग से लिखी गई है। Technical नाम, code और commands जहाँ ज़रूरी हैं, वहीं अपने असली नाम में रखे गए हैं।

> **स्थिति: 29 दिसम्बर 2026।** यह अभी सीखने और engineering practice के लिए बनाया जा रहा backend project है। इसे तैयार production product न समझें। Field Operations के कई business workflows database में काम करते हैं, लेकिन public API, user login/session और tenant membership अभी पूरे नहीं हुए हैं।

## हिन्दी में पढ़ें

- [प्रोजेक्ट का परिचय](Hindi-Project-Overview)
- [Architecture और project के folders](Hindi-Architecture-and-Project-Structure)
- [अपने computer पर project कैसे चलाएँ](Hindi-Development-Setup-and-Usage)
- [Field Operations में कौन-कौन से काम हैं](Hindi-Field-Operations-Product-Guide)
- [Security और customer data की सुरक्षा](Hindi-Security-and-Tenant-Isolation)
- [अब तक का काम और release की स्थिति](Hindi-Release-History-and-Changelog)
- [ज़रूरी documents और design decisions](Hindi-References-and-Architecture-Decisions)
- [आगे की योजना](Hindi-Roadmap-and-Ongoing-Updates)

## इस project में क्या बन रहा है?

इस project में ऐसा backend बनाने का अभ्यास है जिसे कई customer organisations इस्तेमाल कर सकें। इसे multi-tenant कहते हैं। इसका मतलब है कि एक customer का private data दूसरे customer को नहीं दिखना चाहिए।

अभी मुख्य product area **Field Service & Asset Operations** है। इसमें customer, उनकी sites, machines/assets, service requests, work orders, technicians, spare parts और काम पूरा होने का record शामिल है।

## ज़रूरी बातें

- Field Operations के कई workflows PostgreSQL में save होते हैं और database tests से जाँचे गए हैं।
- Identity में registration की नींव, database storage और Argon2id password hashing मौजूद है।
- Public login/session API, tenant membership और authenticated Field Operations API अभी नहीं बने हैं।
- Database की Row-Level Security अकेले user की पहचान या permission साबित नहीं करती।
- अभी production deployment नहीं हुआ है।

इस section के सभी pages हिन्दी में अलग रखे गए हैं। English pages की सामग्री यहाँ मिलाई नहीं गई है।
