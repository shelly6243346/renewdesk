/* RenewDesk demo desk.
   The fictional book and every draft live in this file.
   Drafts are templates. Nothing is sent to a server or a model. */
(function () {
  "use strict";

  var STORAGE_KEY = "renewdesk.demo.v1";

  var STAGES = [
    { id: "upcoming", label: "Upcoming" },
    { id: "remarketing", label: "Remarketing" },
    { id: "quote_ready", label: "Quote ready" },
    { id: "client_review", label: "Client review" },
    { id: "renewed", label: "Renewed" },
    { id: "lost", label: "Lost" }
  ];

  var LINES = [
    "Business owners",
    "Commercial property",
    "Commercial package",
    "Marina liability",
    "Professional liability",
    "Personal auto"
  ];

  var state = null;
  var ui = {
    renewalQuery: "",
    renewalStage: "all",
    coiQuery: "",
    coiFilter: "open",
    taskQuery: "",
    taskFilter: "open",
    clientQuery: "",
    clientLine: "all",
    clientBook: "all"
  };
  var toastTimer = 0;

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function formatISO(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function parseISO(iso) {
    var parts = String(iso).split("-");
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function addDays(base, n) {
    var date = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    date.setDate(date.getDate() + n);
    return formatISO(date);
  }

  function minusOneYear(iso) {
    var date = parseISO(iso);
    date.setFullYear(date.getFullYear() - 1);
    return formatISO(date);
  }

  function daysUntil(iso, now) {
    var target = parseISO(iso).getTime();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return Math.round((target - today) / 86400000);
  }

  function formatDate(iso) {
    return parseISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function formatLong(date) {
    return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }

  function money(amount) {
    if (typeof amount !== "number") return "—";
    return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }

  function signedMoney(amount) {
    if (amount === 0) return "$0";
    return (amount > 0 ? "+" : "−") + money(Math.abs(amount));
  }

  function deltaLabel(quotePremium, expiring) {
    if (typeof quotePremium !== "number") return "—";
    var delta = quotePremium - expiring;
    var pct = expiring ? Math.round((delta / expiring) * 100) : 0;
    var pctBit = pct === 0 ? "" : " (" + (pct > 0 ? "+" : "−") + Math.abs(pct) + "%)";
    return signedMoney(delta) + pctBit;
  }

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function policyById(book, id) { return byId(book.policies, id); }
  function clientById(book, id) { return byId(book.clients, id); }
  function renewalById(book, id) { return byId(book.renewals, id); }
  function coiById(book, id) { return byId(book.cois, id); }
  function taskById(book, id) { return byId(book.tasks, id); }

  function renewalForPolicy(book, policyId) {
    for (var i = 0; i < book.renewals.length; i++) {
      if (book.renewals[i].policyId === policyId) return book.renewals[i];
    }
    return null;
  }

  function policiesFor(book, clientId) {
    return book.policies.filter(function (policy) { return policy.clientId === clientId; });
  }

  function stageLabel(id) {
    for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === id) return STAGES[i].label;
    return id;
  }

  function isClosed(renewal) {
    return renewal.stage === "renewed" || renewal.stage === "lost";
  }

  function countsAsDue(renewal, policy, now) {
    if (!renewal || !policy || isClosed(renewal)) return false;
    return daysUntil(policy.expiration, now) <= 90;
  }

  function greetingName(contact) {
    return String(contact).replace(/^Dr\.\s+/, "").split(" ")[0];
  }

  function signature(agency) {
    return [agency.producer, agency.producerRole, agency.name, agency.phone, agency.email].join("\n");
  }

  function quoteRow(carrier, role, premium, deductible, note, status) {
    return {
      carrier: carrier,
      role: role,
      premium: premium,
      deductible: deductible,
      note: note,
      status: status
    };
  }

  function createSample(now) {
    function on(offset) { return addDays(now, offset); }

    var glRows = [
      ["Each occurrence", "$1,000,000"],
      ["Damage to rented premises", "$100,000"],
      ["Medical expense (any one person)", "$5,000"],
      ["Personal and advertising injury", "$1,000,000"],
      ["General aggregate", "$2,000,000"],
      ["Products / completed operations aggregate", "$2,000,000"]
    ];

    function cov(kind, number, rows) {
      return { kind: kind, policyNumber: number, rows: rows };
    }

    function gl(number) { return cov("Commercial general liability", number, glRows); }

    function property(number, building, bpp, deductible) {
      return cov("Commercial property", number, [
        ["Building", building],
        ["Business personal property", bpp],
        ["Deductible", deductible]
      ]);
    }

    function auto(number) {
      return cov("Commercial auto", number, [
        ["Combined single limit", "$1,000,000"],
        ["Hired auto", "Included"],
        ["Non-owned auto", "Included"]
      ]);
    }

    function wc(number) {
      return cov("Workers compensation and employers liability", number, [
        ["Workers compensation", "Statutory"],
        ["Employers liability, each accident", "$500,000"],
        ["Employers liability, each employee", "$500,000"],
        ["Employers liability, policy limit", "$500,000"]
      ]);
    }

    var agency = {
      name: "Northline Insurance Agency",
      lines: ["41 Exchange Street, Suite 300", "Portland, ME 04101"],
      phone: "(207) 555-0190",
      email: "desk@northline.example",
      producer: "Jordan Hale",
      producerRole: "Account manager",
      staff: 8
    };

    var clients = [
      { id: "c-birch", name: "Birch & Co. Bakery", legalName: "Birch & Co. Bakery LLC", contact: "Elena Birch", role: "Owner", email: "elena@birchandco.example", phone: "(207) 555-0142", city: "Portland, ME", address: ["18 York Street", "Portland, ME 04101"], kind: "Commercial" },
      { id: "c-lumen", name: "Lumen Print Shop", legalName: "Lumen Print Shop LLC", contact: "Marcus Lumen", role: "Owner", email: "marcus@lumenprint.example", phone: "(207) 555-0164", city: "Portland, ME", address: ["14 Exchange Street", "Portland, ME 04101"], kind: "Commercial" },
      { id: "c-maple", name: "Maple Street Apartments", legalName: "Maple Street Apartments LLC", contact: "Priya Shah", role: "Property manager", email: "priya@maplestreetapts.example", phone: "(207) 555-0118", city: "South Portland, ME", address: ["220 Maple Street", "South Portland, ME 04106"], kind: "Commercial" },
      { id: "c-salt", name: "Salt & Pine Restaurant", legalName: "Salt & Pine Restaurant LLC", contact: "Owen Salt", role: "Proprietor", email: "owen@saltandpine.example", phone: "(207) 555-0177", city: "Portland, ME", address: ["55 Wharf Street", "Portland, ME 04101"], kind: "Commercial" },
      { id: "c-harbor", name: "Harborview Dental", legalName: "Harborview Dental PA", contact: "Dr. Helen Cho", role: "Owner dentist", email: "helen@harborviewdental.example", phone: "(207) 555-0133", city: "Falmouth, ME", address: ["12 Depot Road", "Falmouth, ME 04105"], kind: "Commercial" },
      { id: "c-tide", name: "Tidepool Kayak Rentals", legalName: "Tidepool Kayak Rentals LLC", contact: "Sam Rivera", role: "Owner", email: "sam@tidepoolkayak.example", phone: "(207) 555-0194", city: "Cape Elizabeth, ME", address: ["8 Ocean House Road", "Cape Elizabeth, ME 04107"], kind: "Commercial" },
      { id: "c-granite", name: "Granite Peak Landscaping", legalName: "Granite Peak Landscaping LLC", contact: "Chris Granite", role: "Owner", email: "chris@granitepeak.example", phone: "(207) 555-0155", city: "Westbrook, ME", address: ["640 Main Street", "Westbrook, ME 04092"], kind: "Commercial" },
      { id: "c-cedar", name: "Cedar Ridge Construction", legalName: "Cedar Ridge Construction LLC", contact: "Dana Okonkwo", role: "Office manager", email: "dana@cedarridge.example", phone: "(207) 555-0128", city: "Portland, ME", address: ["90 Riverside Street", "Portland, ME 04103"], kind: "Commercial" },
      { id: "c-north", name: "Northwind HVAC", legalName: "Northwind HVAC LLC", contact: "Pat North", role: "Service manager", email: "pat@northwindhvac.example", phone: "(207) 555-0186", city: "Scarborough, ME", address: ["30 Gorham Road", "Scarborough, ME 04074"], kind: "Commercial" },
      { id: "c-west", name: "Westferry Marina", legalName: "Westferry Marina LLC", contact: "Robin West", role: "Harbormaster", email: "robin@westferrymarina.example", phone: "(207) 555-0104", city: "South Portland, ME", address: ["1 Ferry Terminal Road", "South Portland, ME 04106"], kind: "Commercial" },
      { id: "c-elm", name: "Elm & Ivy Florist", legalName: "Elm & Ivy Florist LLC", contact: "June Elm", role: "Owner", email: "june@elmandivy.example", phone: "(207) 555-0160", city: "Portland, ME", address: ["77 Congress Street", "Portland, ME 04101"], kind: "Commercial" },
      { id: "c-oak", name: "Oak Hollow HOA", legalName: "Oak Hollow Homeowners Association", contact: "Riley Chen", role: "Treasurer", email: "board@oakhollowhoa.example", phone: "(207) 555-0199", city: "Yarmouth, ME", address: ["400 Oak Hollow Drive", "Yarmouth, ME 04096"], kind: "Commercial" },
      { id: "c-hale", name: "Naomi Hale", legalName: "Naomi Hale", contact: "Naomi Hale", role: "Personal lines client", email: "naomi@hale-family.example", phone: "(207) 555-0122", city: "Portland, ME", address: ["9 Clark Street", "Portland, ME 04101"], kind: "Personal" }
    ];

    var policies = [
      { id: "p-birch", clientId: "c-birch", line: "Business owners", carrier: "Harbor Mutual", policyNumber: "HM-BOP-448210", premium: 4800, expiration: on(28), limitsSummary: "$1M / $2M", detail: "Bakery location, equipment, and liability.", coverages: [gl("HM-BOP-448210"), property("HM-BOP-448210", "$800,000", "$180,000", "$1,000")] },
      { id: "p-lumen", clientId: "c-lumen", line: "Business owners", carrier: "Pinecrest Insurance", policyNumber: "PI-BOP-220184", premium: 5400, expiration: on(21), limitsSummary: "$1M / $2M", detail: "Print shop, press equipment, and liability.", coverages: [gl("PI-BOP-220184"), property("PI-BOP-220184", "$650,000", "$220,000", "$1,000")] },
      { id: "p-maple", clientId: "c-maple", line: "Commercial property", carrier: "Atlantic Shield", policyNumber: "AS-CPP-118430", premium: 22100, expiration: on(18), limitsSummary: "Building $4.2M", detail: "Habitational building and premises liability.", coverages: [property("AS-CPP-118430", "$4,200,000", "$150,000", "$2,500"), gl("AS-CPP-118430")] },
      { id: "p-salt", clientId: "c-salt", line: "Business owners", carrier: "Harbor Mutual", policyNumber: "HM-BOP-552901", premium: 9100, expiration: on(36), limitsSummary: "$1M / $2M", detail: "Restaurant, including a liquor liability sublimit in the sample file.", coverages: [gl("HM-BOP-552901"), property("HM-BOP-552901", "$1,100,000", "$300,000", "$1,000")] },
      { id: "p-harbor", clientId: "c-harbor", line: "Business owners", carrier: "Summit Indemnity", policyNumber: "SI-BOP-774120", premium: 12400, expiration: on(44), limitsSummary: "$1M / $2M", detail: "Dental office property and liability. Professional liability is separate.", coverages: [gl("SI-BOP-774120"), property("SI-BOP-774120", "$900,000", "$250,000", "$1,000")] },
      { id: "p-harbor-pl", clientId: "c-harbor", line: "Professional liability", carrier: "Summit Indemnity", policyNumber: "SI-PL-774188", premium: 8600, expiration: on(210), limitsSummary: "$1M / $3M", detail: "Claims-made professional liability for the practice. Outside the renewal window.", coverages: [cov("Professional liability", "SI-PL-774188", [["Each claim", "$1,000,000"], ["Aggregate", "$3,000,000"], ["Deductible", "$5,000"], ["Form", "Claims-made sample wording"]])] },
      { id: "p-tide", clientId: "c-tide", line: "Business owners", carrier: "Pinecrest Insurance", policyNumber: "PI-BOP-330912", premium: 6200, expiration: on(52), limitsSummary: "$1M / $2M", detail: "Seasonal kayak rental, shop property, and liability.", coverages: [gl("PI-BOP-330912"), property("PI-BOP-330912", "$400,000", "$80,000", "$1,000")] },
      { id: "p-granite", clientId: "c-granite", line: "Commercial package", carrier: "Meridian Casualty", policyNumber: "MC-PKG-661204", premium: 18750, expiration: on(67), limitsSummary: "$1M CSL", detail: "Landscaping liability, tools, and commercial auto.", coverages: [gl("MC-PKG-661204"), auto("MC-PKG-661204"), cov("Inland marine", "MC-PKG-661204", [["Scheduled tools and equipment", "$75,000"], ["Deductible", "$1,000"]])] },
      { id: "p-cedar", clientId: "c-cedar", line: "Commercial package", carrier: "Oak & Stone Specialty", policyNumber: "OS-PKG-908441", premium: 38600, expiration: on(74), limitsSummary: "$1M CSL", detail: "General liability, commercial auto, and workers compensation.", coverages: [gl("OS-PKG-908441"), auto("OS-PKG-908441"), wc("OS-PKG-908441")] },
      { id: "p-north", clientId: "c-north", line: "Commercial package", carrier: "Atlantic Shield", policyNumber: "AS-PKG-441778", premium: 15750, expiration: on(88), limitsSummary: "$1M CSL", detail: "HVAC liability and a small commercial auto schedule.", coverages: [gl("AS-PKG-441778"), auto("AS-PKG-441778")] },
      { id: "p-west", clientId: "c-west", line: "Marina liability", carrier: "Summit Indemnity", policyNumber: "SI-MAR-150033", premium: 27400, expiration: on(15), limitsSummary: "$1M / $2M", detail: "Marina operators liability. The renewal was lost to a captive in this sample.", coverages: [cov("Marina operators liability", "SI-MAR-150033", [["Each occurrence", "$1,000,000"], ["Aggregate", "$2,000,000"], ["Protection and indemnity", "$1,000,000"]])] },
      { id: "p-elm", clientId: "c-elm", line: "Business owners", carrier: "Harbor Mutual", policyNumber: "HM-BOP-229100", premium: 3100, expiration: on(340), limitsSummary: "$1M / $2M", detail: "Florist shop. Renewed with the incumbent in this sample.", coverages: [gl("HM-BOP-229100"), property("HM-BOP-229100", "$500,000", "$120,000", "$1,000")] },
      { id: "p-oak", clientId: "c-oak", line: "Commercial property", carrier: "Meridian Casualty", policyNumber: "MC-CPP-700512", premium: 19800, expiration: on(120), limitsSummary: "Building $6.5M", detail: "Association property. Outside the 90-day window.", coverages: [property("MC-CPP-700512", "$6,500,000", "$80,000", "$5,000"), gl("MC-CPP-700512")] },
      { id: "p-hale", clientId: "c-hale", line: "Personal auto", carrier: "Harbor Mutual", policyNumber: "HM-PA-100245", premium: 1640, expiration: on(200), limitsSummary: "250/500/100", detail: "One Honda CR-V on a personal auto policy.", coverages: [cov("Personal auto", "HM-PA-100245", [["Bodily injury liability", "$250,000 / $500,000"], ["Property damage", "$100,000"], ["Uninsured motorist", "$250,000 / $500,000"], ["Vehicle", "Honda CR-V, sample unit HALE-1"]])] }
    ];

    var renewals = [
      { id: "r-maple", policyId: "p-maple", stage: "upcoming", summary: "Incumbent indication only. Remarketing has not started.", draftOverride: null, quotes: [quoteRow("Atlantic Shield", "incumbent", 23205, "$2,500", "Renewal indication only. Property deductible unchanged. Not sent to other carriers yet.", "indication")] },
      { id: "r-lumen", policyId: "p-lumen", stage: "client_review", summary: "Three firm quotes. The draft is with the client for review.", draftOverride: null, quotes: [quoteRow("Pinecrest Insurance", "incumbent", 5670, "$1,000", "Firm at 5% over expiring. Same limits.", "firm"), quoteRow("Harbor Mutual", "alternative", 5290, "$1,000", "Limits match. The equipment floater is narrower.", "firm"), quoteRow("Meridian Casualty", "alternative", 5580, "$500", "Lower property deductible. Premium sits between the other two.", "firm")] },
      { id: "r-birch", policyId: "p-birch", stage: "remarketing", summary: "Two numbers are in. Atlantic Shield is still out.", draftOverride: null, quotes: [quoteRow("Harbor Mutual", "incumbent", 5040, "$1,000", "Indication at 5% over expiring. Same limits and additional-insured wording.", "indication"), quoteRow("Pinecrest Insurance", "alternative", 4690, "$2,500", "Liability limits match. The property deductible rises to $2,500.", "firm"), quoteRow("Atlantic Shield", "alternative", null, "$1,000", "Submission is out. No number is back in this sample.", "waiting")] },
      { id: "r-salt", policyId: "p-salt", stage: "remarketing", summary: "Meridian is in below the expiring premium. Oak & Stone has not replied.", draftOverride: null, quotes: [quoteRow("Harbor Mutual", "incumbent", 9555, "$1,000", "Indication at 5% over expiring.", "indication"), quoteRow("Meridian Casualty", "alternative", 8890, "$2,500", "Liquor liability sublimit matches the expiring $1,000,000.", "firm"), quoteRow("Oak & Stone Specialty", "alternative", null, "—", "Asked for five-year loss runs. Still out.", "waiting")] },
      { id: "r-harbor", policyId: "p-harbor", stage: "quote_ready", summary: "Quote ready. Professional liability is a separate policy and is not part of this comparison.", draftOverride: null, quotes: [quoteRow("Summit Indemnity", "incumbent", 13020, "$1,000", "Firm renewal at 5% over expiring.", "firm"), quoteRow("Harbor Mutual", "alternative", 12150, "$1,000", "This quote is the business owners policy only.", "firm"), quoteRow("Atlantic Shield", "alternative", 12880, "$1,000", "Sample quote includes a $25,000 equipment breakdown sublimit.", "firm")] },
      { id: "r-tide", policyId: "p-tide", stage: "client_review", summary: "The client has the comparison and has not picked an option.", draftOverride: null, quotes: [quoteRow("Pinecrest Insurance", "incumbent", 6510, "$1,000", "Firm renewal.", "firm"), quoteRow("Harbor Mutual", "alternative", 5980, "$1,000", "Below expiring. Seasonal operation wording matches.", "firm"), quoteRow("Atlantic Shield", "alternative", 6400, "$1,000", "Sample quote applies a seasonal shutdown credit.", "firm")] },
      { id: "r-granite", policyId: "p-granite", stage: "quote_ready", summary: "Three firm quotes on the landscaping package.", draftOverride: null, quotes: [quoteRow("Meridian Casualty", "incumbent", 19690, "$1,000", "Firm renewal on the package.", "firm"), quoteRow("Oak & Stone Specialty", "alternative", 18110, "$2,500", "Lower premium. Tools and equipment deductible is higher.", "firm"), quoteRow("Summit Indemnity", "alternative", 19240, "$1,000", "Hired and non-owned auto included, same as expiring.", "firm")] },
      { id: "r-cedar", policyId: "p-cedar", stage: "upcoming", summary: "Large account. Indication only. Loss runs are not re-marketed in this sample.", draftOverride: null, quotes: [quoteRow("Oak & Stone Specialty", "incumbent", 40530, "$2,500", "Account indication for liability, auto, and workers compensation.", "indication")] },
      { id: "r-north", policyId: "p-north", stage: "upcoming", summary: "Indication only. Two hired-auto claims are in the sample file.", draftOverride: null, quotes: [quoteRow("Atlantic Shield", "incumbent", 16540, "$1,000", "Rounded indication. Two hired-auto claims are in the sample loss history.", "indication")] },
      { id: "r-oak", policyId: "p-oak", stage: "upcoming", summary: "Outside the 90-day window, on the board so a later month is not a surprise.", draftOverride: null, quotes: [quoteRow("Meridian Casualty", "incumbent", 20790, "$5,000", "Early indication. Not in the 90-day at-risk total.", "indication")] },
      { id: "r-west", policyId: "p-west", stage: "lost", summary: "The client moved the marina to a captive. Kept here so the loss is visible.", draftOverride: null, quotes: [quoteRow("Summit Indemnity", "incumbent", 30140, "$2,500", "Renewal was offered. The client chose a captive instead.", "firm"), quoteRow("Atlantic Shield", "alternative", 28900, "$2,500", "Also quoted. The account still moved.", "firm")] },
      { id: "r-elm", policyId: "p-elm", stage: "renewed", summary: "Bound with Harbor Mutual at the expiring premium.", draftOverride: null, quotes: [quoteRow("Harbor Mutual", "incumbent", 3100, "$1,000", "Bound at the expiring premium.", "firm")] }
    ];

    var cois = [
      { id: "coi-birch", clientId: "c-birch", policyId: "p-birch", status: "new", sentOn: null, received: on(-1), needed: on(4), requesterName: "Miles Adler", requesterEmail: "miles@aldergc.example", holderName: "Alder General Contractors LLC", holderAddress: ["400 Commercial Street, Suite 210", "Portland, ME 04101"], job: "Kitchen build-out at 18 York Street, Portland", additionalInsured: true, waiver: true, primary: true, note: "Please issue before the contractor mobilizes." },
      { id: "coi-cedar", clientId: "c-cedar", policyId: "p-cedar", status: "new", sentOn: null, received: on(-2), needed: on(2), requesterName: "Alex Nguyen", requesterEmail: "permits@portmere-dpw.example", holderName: "Portmere Public Works", holderAddress: ["500 Harbor Office Road", "Portland, ME 04101"], job: "Sidewalk closure permit for a tenant fit-out", additionalInsured: true, waiver: false, primary: false, note: "The permit desk asked for the certificate with the holder named exactly." },
      { id: "coi-maple", clientId: "c-maple", policyId: "p-maple", status: "new", sentOn: null, received: on(-1), needed: on(9), requesterName: "Nina Brooks", requesterEmail: "nina@foreriverlending.example", holderName: "Fore River Lending", holderAddress: ["77 Commercial Street", "Portland, ME 04101"], job: "Refinance file for 220 Maple Street", additionalInsured: false, waiver: false, primary: false, mortgagee: true, note: "Lender wants the property carrier and the building limit on the certificate." },
      { id: "coi-tide", clientId: "c-tide", policyId: "p-tide", status: "new", sentOn: null, received: on(-3), needed: on(6), requesterName: "Casey Bloom", requesterEmail: "casey@portmereparks.example", holderName: "Portmere Parks Conservancy", holderAddress: ["20 Eastern Promenade", "Portland, ME 04101"], job: "Weekend paddle demo on the Eastern Promenade", additionalInsured: true, waiver: false, primary: false, note: "Event is next weekend. They asked for additional insured wording." },
      { id: "coi-granite", clientId: "c-granite", policyId: "p-granite", status: "sent", sentOn: on(-1), received: on(-6), needed: on(-1), requesterName: "Harper Seawall", requesterEmail: "harper@seawallhomes.example", holderName: "Seawall Homes LLC", holderAddress: ["15 Ocean Avenue", "Cape Elizabeth, ME 04107"], job: "Spring cleanup contract at 15 Ocean Avenue", additionalInsured: true, waiver: true, primary: false, note: "Already marked sent in the sample, so the inbox has a completed item." },
      { id: "coi-lumen", clientId: "c-lumen", policyId: "p-lumen", status: "new", sentOn: null, received: on(-1), needed: on(3), requesterName: "Lee Park", requesterEmail: "lee@exchangestreetprops.example", holderName: "Exchange Street Properties LLC", holderAddress: ["14 Exchange Street", "Portland, ME 04101"], job: "Landlord certificate for the print shop lease", additionalInsured: true, waiver: true, primary: true, note: "Lease requires additional insured, waiver, and primary wording." }
    ];

    var tasks = [
      { id: "t-cedar-truck", clientId: "c-cedar", policyId: "p-cedar", type: "Endorsement", status: "open", subject: "Add the new F-350 to the auto policy", fromName: "Dana Okonkwo", fromEmail: "dana@cedarridge.example", received: on(-4), due: on(-2), draftOverride: null, request: "We picked up a 2024 Ford F-350 yesterday. Sample VIN SAMPLE-VIN-350-014. It is garaged at 90 Riverside Street, Portland, ME 04103. Please add it effective the pickup day and send ID cards for the glove box." },
      { id: "t-salt-bill", clientId: "c-salt", policyId: "p-salt", type: "Billing", status: "open", subject: "Installment went up on the restaurant policy", fromName: "Owen Salt", fromEmail: "owen@saltandpine.example", received: on(-3), due: on(-3), draftOverride: null, request: "The draft that hit the account this month is higher than last month. We did not ask for any changes. Can you tell me what moved before I call the bank?" },
      { id: "t-birch-oven", clientId: "c-birch", policyId: "p-birch", type: "Endorsement", status: "open", subject: "Add the new deck oven at 18 York Street", fromName: "Elena Birch", fromEmail: "elena@birchandco.example", received: on(-2), due: on(-1), draftOverride: null, request: "The second deck oven was installed last week. Serial SAMPLE-OVEN-220. Please add it to the equipment schedule. The installer wants a certificate, and I sent that as its own request." },
      { id: "t-hale-id", clientId: "c-hale", policyId: "p-hale", type: "ID card", status: "open", subject: "ID cards for the personal auto", fromName: "Naomi Hale", fromEmail: "naomi@hale-family.example", received: on(-1), due: on(1), draftOverride: null, request: "The glove-box card is faded and the registration is due. Please send two ID cards for the Honda CR-V on the personal auto policy." },
      { id: "t-harbor-cov", clientId: "c-harbor", policyId: "p-harbor-pl", type: "Coverage question", status: "open", subject: "Is a visiting specialist covered on the professional liability?", fromName: "Dr. Helen Cho", fromEmail: "helen@harborviewdental.example", received: on(-1), due: on(5), draftOverride: null, request: "A specialist is covering the practice for two Fridays next month. She has her own policy. Do we need to add her to ours for those days, or is the current form enough?" },
      { id: "t-north-id", clientId: "c-north", policyId: "p-north", type: "ID card", status: "open", subject: "ID card for the replacement cargo van", fromName: "Pat North", fromEmail: "pat@northwindhvac.example", received: on(-2), due: on(4), draftOverride: null, request: "The 2019 van was replaced. The new unit is a 2025 Ford Transit, sample unit number NW-14. Please send a commercial auto ID card we can keep in the van." },
      { id: "t-maple-bill", clientId: "c-maple", policyId: "p-maple", type: "Billing", status: "open", subject: "Lender asked for proof the property premium is paid", fromName: "Priya Shah", fromEmail: "priya@maplestreetapts.example", received: on(-1), due: on(8), draftOverride: null, request: "Fore River Lending wants a paid receipt for the current property term before they clear a refinance file. Can you send something I can forward?" },
      { id: "t-elm-payee", clientId: "c-elm", policyId: "p-elm", type: "Endorsement", status: "done", subject: "Loss payee change for the cooler loan", fromName: "June Elm", fromEmail: "june@elmandivy.example", received: on(-20), due: on(-12), draftOverride: null, request: "The cooler loan moved from a credit union to Fore River Lending. Please update the loss payee." }
    ];

    var book = {
      version: 1,
      seededOn: formatISO(now),
      agency: agency,
      clients: clients,
      policies: policies,
      renewals: renewals,
      cois: cois,
      tasks: tasks
    };

    assertLinked(book);
    return book;
  }

  function assertLinked(book) {
    book.policies.forEach(function (policy) {
      if (!clientById(book, policy.clientId)) throw new Error("Missing client for " + policy.id);
    });
    book.renewals.forEach(function (renewal) {
      if (!policyById(book, renewal.policyId)) throw new Error("Missing policy for " + renewal.id);
    });
    var seen = {};
    book.renewals.forEach(function (renewal) {
      if (seen[renewal.policyId]) throw new Error("Duplicate renewal for " + renewal.policyId);
      seen[renewal.policyId] = true;
    });
    book.cois.forEach(function (coi) {
      if (!clientById(book, coi.clientId) || !policyById(book, coi.policyId)) throw new Error("Broken COI " + coi.id);
    });
    book.tasks.forEach(function (task) {
      if (!clientById(book, task.clientId) || !policyById(book, task.policyId)) throw new Error("Broken task " + task.id);
    });
  }

  function computeKpis(book, now) {
    var due = 0;
    var premium = 0;
    var windows = {
      past: { count: 0, premium: 0 },
      d30: { count: 0, premium: 0 },
      d60: { count: 0, premium: 0 },
      d90: { count: 0, premium: 0 }
    };
    book.renewals.forEach(function (renewal) {
      var policy = policyById(book, renewal.policyId);
      if (!countsAsDue(renewal, policy, now)) return;
      var days = daysUntil(policy.expiration, now);
      due += 1;
      premium += policy.premium;
      var bucket = days < 0 ? "past" : days <= 30 ? "d30" : days <= 60 ? "d60" : "d90";
      windows[bucket].count += 1;
      windows[bucket].premium += policy.premium;
    });
    return {
      renewalsDue: due,
      premiumAtRisk: premium,
      openCoi: book.cois.filter(function (coi) { return coi.status !== "sent"; }).length,
      tasksOverdue: book.tasks.filter(function (task) {
        return task.status !== "done" && daysUntil(task.due, now) < 0;
      }).length,
      windows: windows
    };
  }

  function buildRenewalDraft(book, renewal) {
    var policy = policyById(book, renewal.policyId);
    var client = clientById(book, policy.clientId);
    var first = greetingName(client.contact);
    var lines = [];
    var sign = signature(book.agency);
    if (renewal.stage === "renewed") {
      return [
        "Subject: Renewal complete — " + client.name,
        "",
        "Hi " + first + ",",
        "",
        "This confirms the " + policy.line.toLowerCase() + " (" + policy.policyNumber + ") is renewed with " + policy.carrier + " through " + formatDate(policy.expiration) + ". The annual premium on the term is " + money(policy.premium) + ".",
        "",
        "I will send the binder paperwork as a follow-up. Call me if a certificate holder needs the new dates.",
        "",
        sign
      ].join("\n");
    }
    if (renewal.stage === "lost") {
      return [
        "Subject: Closing the renewal file — " + client.name,
        "",
        "Hi " + first + ",",
        "",
        "I am closing our renewal file for the " + policy.line.toLowerCase() + " (" + policy.policyNumber + "). You let us know the account is moving. The term on our policy runs through " + formatDate(policy.expiration) + ".",
        "",
        "If that changes, call the desk and I will reopen it.",
        "",
        sign
      ].join("\n");
    }

    var priced = renewal.quotes.filter(function (quote) { return typeof quote.premium === "number"; });
    var waiting = renewal.quotes.filter(function (quote) { return typeof quote.premium !== "number"; });
    var lowest = priced.slice().sort(function (a, b) { return a.premium - b.premium; })[0];
    lines.push("Subject: " + policy.line + " renewal for " + client.name + " — " + formatDate(policy.expiration));
    lines.push("");
    lines.push("Hi " + first + ",");
    lines.push("");
    lines.push("Your " + policy.line.toLowerCase() + " with " + policy.carrier + " (" + policy.policyNumber + ") expires on " + formatDate(policy.expiration) + ". The expiring annual premium is " + money(policy.premium) + ". I do not want this to sit in a thread while the date gets close.");
    lines.push("");
    if (priced.length <= 1) {
      lines.push("I have the incumbent indication and I have not sent the account to other carriers yet. If you want a market check, I can start it this week and still leave time for a decision.");
      if (priced.length === 1) {
        lines.push("");
        lines.push(priced[0].carrier + " indication: " + money(priced[0].premium) + ". " + priced[0].note);
      }
    } else {
      lines.push("I put more than one number on the page so you are not looking at a single option:");
      lines.push("");
      priced.forEach(function (quote) {
        var tag = quote.role === "incumbent" ? "Incumbent" : "Alternative";
        lines.push("- " + quote.carrier + " (" + tag + "): " + money(quote.premium) + ". " + quote.note);
      });
      waiting.forEach(function (quote) {
        lines.push("- " + quote.carrier + ": still out. I will add the number when it is back.");
      });
    }
    lines.push("");
    if (lowest) {
      lines.push("The lowest premium on this page is " + lowest.carrier + " at " + money(lowest.premium) + " (" + signedMoney(lowest.premium - policy.premium) + " versus expiring). Premium is one term. I want to walk through deductibles and any additional-insured wording before you choose.");
    }
    lines.push("");
    lines.push("Reply with a time that works, or tell me to keep the incumbent and close the file.");
    lines.push("");
    lines.push(sign);
    return lines.join("\n");
  }

  function renewalDraftText(book, renewal) {
    if (renewal.draftOverride != null) return renewal.draftOverride;
    return buildRenewalDraft(book, renewal);
  }

  function buildTaskReply(book, task) {
    var client = clientById(book, task.clientId);
    var policy = policyById(book, task.policyId);
    var first = greetingName(client.contact);
    var intro = "Hi " + first + ",\n\nI have your note: \"" + task.subject + ".\"\n\nWhat I received:\n" + task.request + "\n\n";
    var body;
    if (task.type === "Endorsement") {
      body = "I am sending this to " + policy.carrier + " on " + policy.policyNumber + ". I will confirm the premium change and the effective date before I tell you it is on the policy. I will not describe it as bound until the carrier issues it.";
    } else if (task.type === "ID card") {
      body = "I am preparing ID cards for the " + policy.line.toLowerCase() + " (" + policy.policyNumber + ") with " + policy.carrier + ". I will send them when the unit list matches the policy. If you need a card today for a registration deadline, call the desk and ask for me.";
    } else if (task.type === "Billing") {
      body = "I am comparing the latest installment with the annual premium of " + money(policy.premium) + " on " + policy.policyNumber + ". A change usually comes from an endorsement, an audit, or a carrier fee. I will send the line items rather than guess in this email.";
    } else {
      body = "I am reading the question against " + policy.policyNumber + " with " + policy.carrier + " before I answer in writing. I will come back with what the form says and what it does not say.";
    }
    return "Subject: Re: " + task.subject + "\n\n" + intro + body + "\n\n" + signature(book.agency);
  }

  function taskDraftText(book, task) {
    if (task.draftOverride != null) return task.draftOverride;
    return buildTaskReply(book, task);
  }

  function deskNote(book, renewal) {
    var policy = policyById(book, renewal.policyId);
    if (renewal.stage === "renewed") return "Template note: this term is marked Renewed, so its premium is off the at-risk total.";
    if (renewal.stage === "lost") return "Template note: this term is marked Lost, so its premium is off the at-risk total.";
    var priced = renewal.quotes.filter(function (quote) { return typeof quote.premium === "number"; });
    if (!priced.length) return "Template note: no premium is back yet. The draft names a carrier once a number is on the page.";
    var lowest = priced.slice().sort(function (a, b) { return a.premium - b.premium; })[0];
    var delta = signedMoney(lowest.premium - policy.premium);
    if (lowest.role === "incumbent") {
      return "Template note: the incumbent is the lowest number on this page, " + money(lowest.premium) + ", which is " + delta + " versus the expiring premium. Staying avoids a form change if the wording already fits.";
    }
    return "Template note: " + lowest.carrier + " is the lowest premium at " + money(lowest.premium) + " (" + delta + " versus expiring). Read the deductible and the additional-insured wording before you recommend a move.";
  }

  function whenLabel(renewal, policy, now) {
    var days = daysUntil(policy.expiration, now);
    if (renewal.stage === "renewed") return "Renewed";
    if (renewal.stage === "lost") return days >= 0 ? "Lost · " + days + " days left on term" : "Lost";
    if (days < 0) return Math.abs(days) + " days past expiration";
    if (days === 0) return "Expires today";
    if (days === 1) return "1 day";
    return days + " days";
  }

  function dueLabel(iso, now) {
    var days = daysUntil(iso, now);
    if (days < 0) {
      var n = Math.abs(days);
      return n === 1 ? "1 day overdue" : n + " days overdue";
    }
    if (days === 0) return "Due today";
    if (days === 1) return "Due tomorrow";
    return "Due in " + days + " days";
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || data.version !== 1) return null;
      if (!Array.isArray(data.clients) || !Array.isArray(data.policies) || !Array.isArray(data.renewals) || !Array.isArray(data.cois) || !Array.isArray(data.tasks)) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      var banner = document.getElementById("banner");
      if (banner && !banner.dataset.warned) {
        banner.dataset.warned = "1";
        banner.textContent = banner.textContent + " This browser did not store changes.";
      }
      return false;
    }
  }

  function toast(message) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3400);
  }

  function parseRoute() {
    var raw = (location.hash || "").replace(/^#/, "");
    var parts = raw.split("/").filter(Boolean);
    var known = { dashboard: 1, renewals: 1, coi: 1, tasks: 1, clients: 1 };
    if (!parts.length || !known[parts[0]]) return { name: "dashboard", id: null, filter: null };
    if (parts[1] === "filter") return { name: parts[0], id: null, filter: parts[2] || "all" };
    return { name: parts[0], id: parts[1] || null, filter: null };
  }

  function listHref(name) {
    if (name === "tasks") return ui.taskFilter && ui.taskFilter !== "open" ? "#tasks/filter/" + ui.taskFilter : "#tasks";
    if (name === "coi") return ui.coiFilter && ui.coiFilter !== "open" ? "#coi/filter/" + ui.coiFilter : "#coi";
    return "#" + name;
  }

  function matches(query, parts) {
    if (!query || !String(query).trim()) return true;
    return parts.join(" ").toLowerCase().indexOf(String(query).trim().toLowerCase()) !== -1;
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = String(value);
  }

  function paintCounts(now) {
    var kpis = computeKpis(state, now);
    setText("count-renewals", kpis.renewalsDue);
    setText("count-coi", kpis.openCoi);
    setText("count-tasks", kpis.tasksOverdue);
  }

  function highlightNav(route) {
    var links = document.querySelectorAll("[data-nav]");
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute("data-nav") === route.name) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    }
  }

  function chip(href, label, on) {
    return '<a class="chip" href="' + href + '"' + (on ? ' aria-current="true"' : "") + ">" + esc(label) + "</a>";
  }

  function renderDashboard(view, now) {
    var kpis = computeKpis(state, now);
    var outside = { count: 0, premium: 0 };
    state.renewals.forEach(function (renewal) {
      if (isClosed(renewal)) return;
      var policy = policyById(state, renewal.policyId);
      if (daysUntil(policy.expiration, now) > 90) {
        outside.count += 1;
        outside.premium += policy.premium;
      }
    });
    var maxPremium = Math.max(kpis.windows.d30.premium, kpis.windows.d60.premium, kpis.windows.d90.premium, kpis.windows.past.premium, 1);
    function windowRow(label, bucket) {
      var width = Math.round((bucket.premium / maxPremium) * 100);
      return '<a class="window-row" href="#renewals"><b>' + esc(label) + '</b><span class="bar" aria-hidden="true"><span style="width:' + width + '%"></span></span><span class="window-meta">' + bucket.count + " · " + money(bucket.premium) + "</span></a>";
    }
    var windows = "";
    if (kpis.windows.past.count) windows += windowRow("Past expiration", kpis.windows.past);
    windows += windowRow("Next 30 days", kpis.windows.d30);
    windows += windowRow("31–60 days", kpis.windows.d60);
    windows += windowRow("61–90 days", kpis.windows.d90);
    if (outside.count) {
      windows += '<a class="window-row" href="#renewals"><b>Outside 90 days</b><span class="bar" aria-hidden="true"><span style="width:0"></span></span><span class="window-meta">' + outside.count + " · " + money(outside.premium) + " · not in the at-risk total</span></a>";
    }

    var items = [];
    state.tasks.forEach(function (task) {
      if (task.status === "done") return;
      var days = daysUntil(task.due, now);
      if (days >= 0) return;
      var client = clientById(state, task.clientId);
      items.push({ sort: days, href: "#tasks/" + task.id, title: task.subject, meta: client.name + " · " + dueLabel(task.due, now), tone: "tone-bad" });
    });
    state.cois.forEach(function (coi) {
      if (coi.status === "sent") return;
      var days = daysUntil(coi.needed, now);
      if (days > 7) return;
      var client = clientById(state, coi.clientId);
      var meta = client.name + " · " + (days < 0 ? Math.abs(days) + "d past the needed date" : days === 0 ? "needed today" : "needed in " + days + "d");
      items.push({ sort: days, href: "#coi/" + coi.id, title: "COI · " + coi.holderName, meta: meta, tone: days < 0 ? "tone-bad" : "tone-warn" });
    });
    items.sort(function (a, b) { return a.sort - b.sort; });
    var attention = items.length ? items.slice(0, 6).map(function (item) {
      return '<a class="attn" href="' + item.href + '"><b>' + esc(item.title) + '</b><span class="' + item.tone + '">' + esc(item.meta) + "</span></a>";
    }).join("") : '<p class="empty">Nothing is overdue, and no open certificate is needed within 7 days.</p>';

    var coiSoon = state.cois.filter(function (coi) {
      return coi.status !== "sent" && daysUntil(coi.needed, now) <= 7;
    }).length;

    view.innerHTML =
      '<header class="page-head"><h1>Dashboard</h1><p class="lede">' + esc(state.agency.name) + " · " + state.agency.staff + " people · fictional book seeded " + esc(formatDate(state.seededOn)) + ". Today is " + esc(formatLong(now)) + '. Drafts in this demo are simulated templates.</p></header>' +
      '<div class="kpis">' +
        '<a class="kpi" href="#renewals"><span class="kpi-label">Renewals due</span><span class="kpi-value num">' + kpis.renewalsDue + '</span><span class="kpi-sub">Open stages expiring within 90 days</span></a>' +
        '<a class="kpi" href="#renewals"><span class="kpi-label">Premium at risk</span><span class="kpi-value num">' + money(kpis.premiumAtRisk) + '</span><span class="kpi-sub">Current annual premium on those policies</span></a>' +
        '<a class="kpi" href="#coi"><span class="kpi-label">Open COI requests</span><span class="kpi-value num">' + kpis.openCoi + '</span><span class="kpi-sub">' + coiSoon + " needed within 7 days</span></a>" +
        '<a class="kpi" href="#tasks/filter/overdue"><span class="kpi-label">Tasks overdue</span><span class="kpi-value num">' + kpis.tasksOverdue + '</span><span class="kpi-sub">Open or waiting, due before today</span></a>' +
      "</div>" +
      '<p class="formula">Renewals due counts open stages with an expiration in the next 90 days, including any already past expiration. Premium at risk adds their current annual premium. Renewed and lost stay off that total. Open COI requests are the ones not marked sent. Tasks overdue are still open or waiting on a carrier, with a due date before today.</p>' +
      '<div class="split">' +
        '<section class="card"><h2>Renewal windows</h2>' + windows + "</section>" +
        '<section class="card"><h2>Needs a person</h2>' + attention + "</section>" +
      "</div>";
  }

  function renderRenewals(view, route, now) {
    view.innerHTML =
      '<header class="page-head"><h1>Renewals</h1><p class="lede">Six stages, from the first look at an expiration through renewed or lost. Open a card for the quote comparison and the simulated renewal email.</p></header>' +
      '<div class="toolbar">' +
        '<input class="search" id="renewal-search" type="search" placeholder="Search client, carrier, or policy" value="' + esc(ui.renewalQuery) + '" aria-label="Search renewals">' +
        '<select class="select" id="renewal-stage" aria-label="Filter by stage">' +
          '<option value="all"' + (ui.renewalStage === "all" ? " selected" : "") + ">All stages</option>" +
          STAGES.map(function (stage) {
            return '<option value="' + stage.id + '"' + (ui.renewalStage === stage.id ? " selected" : "") + ">" + esc(stage.label) + "</option>";
          }).join("") +
        "</select>" +
      '</div><div id="renewal-board"></div>' +
      panelShell(route, "renewals");
    paintRenewalBoard(now);
    if (route.id) fillPanel(renewalPanel(route.id, now));
  }

  function paintRenewalBoard(now) {
    var board = document.getElementById("renewal-board");
    if (!board) return;
    var stages = ui.renewalStage === "all" ? STAGES : STAGES.filter(function (stage) { return stage.id === ui.renewalStage; });
    var html = stages.map(function (stage) {
      var cards = state.renewals.filter(function (renewal) {
        if (renewal.stage !== stage.id) return false;
        var policy = policyById(state, renewal.policyId);
        var client = clientById(state, policy.clientId);
        return matches(ui.renewalQuery, [client.name, client.contact, policy.line, policy.carrier, policy.policyNumber, stage.label]);
      }).sort(function (a, b) {
        var da = daysUntil(policyById(state, a.policyId).expiration, now);
        var db = daysUntil(policyById(state, b.policyId).expiration, now);
        return da - db;
      });
      if (ui.renewalQuery && !cards.length && ui.renewalStage === "all") return "";
      var body = cards.length ? cards.map(function (renewal) {
        var policy = policyById(state, renewal.policyId);
        var client = clientById(state, policy.clientId);
        var days = daysUntil(policy.expiration, now);
        var outside = days > 90 && !isClosed(renewal);
        var selected = location.hash === "#renewals/" + renewal.id ? " is-selected" : "";
        return '<a class="policy-card' + selected + '" href="#renewals/' + renewal.id + '">' +
          '<span class="pill" data-stage="' + renewal.stage + '">' + esc(stage.label) + "</span>" +
          "<strong>" + esc(client.name) + "</strong>" +
          '<span class="muted">' + esc(policy.line) + " · " + esc(policy.carrier) + "</span>" +
          (outside ? '<span class="muted">Outside 90 days</span>' : "") +
          '<span class="card-foot"><span>' + esc(whenLabel(renewal, policy, now)) + '</span><span class="prem">' + money(policy.premium) + "</span></span>" +
        "</a>";
      }).join("") : '<p class="empty-mini">Nothing in this stage.</p>';
      return '<section class="column"><header class="col-head"><h2>' + esc(stage.label) + '</h2><span class="count">' + cards.length + "</span></header>" + body + "</section>";
    }).join("");
    if (!html) html = '<p class="empty">No renewals match that search.</p>';
    board.className = "board" + (ui.renewalStage === "all" ? "" : " is-filtered");
    board.innerHTML = html;
  }

  function renewalPanel(id, now) {
    var renewal = renewalById(state, id);
    if (!renewal) return missingPanel("renewals", "That renewal");
    var policy = policyById(state, renewal.policyId);
    var client = clientById(state, policy.clientId);
    var days = daysUntil(policy.expiration, now);
    var outside = days > 90 && !isClosed(renewal);
    var priced = renewal.quotes.filter(function (quote) { return typeof quote.premium === "number"; });
    var low = priced.length ? Math.min.apply(null, priced.map(function (quote) { return quote.premium; })) : null;
    var rows = renewal.quotes.map(function (quote) {
      var lowClass = low != null && quote.premium === low ? " class=\"is-low\"" : "";
      var role = quote.role === "incumbent" ? "Incumbent" : "Alternative";
      var status = quote.status === "firm" ? "Firm quote" : quote.status === "indication" ? "Indication" : "Waiting";
      return "<tr" + lowClass + "><td><strong>" + esc(quote.carrier) + "</strong><br><span class=\"muted\">" + role + "</span></td><td>" + esc(status) + "</td><td class=\"num\">" + money(quote.premium) + "</td><td class=\"num\">" + esc(deltaLabel(quote.premium, policy.premium)) + "</td><td>" + esc(quote.deductible) + "</td><td>" + esc(quote.note) + "</td></tr>";
    }).join("");
    var stages = STAGES.map(function (stage) {
      var pressed = stage.id === renewal.stage ? "true" : "false";
      return '<button type="button" class="btn btn-ghost stage-btn" data-act="stage" data-id="' + renewal.id + '" data-stage="' + stage.id + '" aria-pressed="' + pressed + '">' + esc(stage.label) + "</button>";
    }).join("");
    return (
      '<a class="scrim" tabindex="-1" href="#renewals" aria-label="Close renewal"></a>' +
      '<aside class="panel" role="region" aria-labelledby="panel-title">' +
        '<div class="panel-top"><h2 id="panel-title">' + esc(client.name) + '</h2><a class="btn btn-ghost" href="#renewals">Close</a></div>' +
        '<div class="panel-body">' +
          '<p class="meta-line">' + esc(policy.line) + " · " + esc(policy.carrier) + ' · <span class="mono">' + esc(policy.policyNumber) + "</span></p>" +
          '<p class="muted" style="margin-top:6px">' + esc(renewal.summary) + "</p>" +
          '<div class="facts">' +
            "<div class=\"fact\"><span>Expiration</span><strong>" + esc(formatDate(policy.expiration)) + "</strong></div>" +
            "<div class=\"fact\"><span>Timing</span><strong>" + esc(whenLabel(renewal, policy, now)) + "</strong></div>" +
            "<div class=\"fact\"><span>Expiring premium</span><strong>" + money(policy.premium) + "</strong></div>" +
          "</div>" +
          (outside ? '<p class="muted">This expiration is outside 90 days, so it stays on the board and out of premium at risk.</p>' : "") +
          '<h3 class="section-block" style="margin-top:8px">Stage</h3>' +
          '<div class="stage-switch" role="group" aria-label="Renewal stage">' + stages + "</div>" +
          '<section class="section-block"><h3>Carrier quotes</h3>' +
            '<p class="sim-label">Sample comparison. These numbers are fictional and are not a live rating call.</p>' +
            '<div class="table-scroll"><table><thead><tr><th>Carrier</th><th>Status</th><th class="num">Premium</th><th class="num">Versus expiring</th><th>Deductible</th><th>Note</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
            '<p class="desk-note">' + esc(deskNote(state, renewal)) + "</p>" +
          "</section>" +
          '<section class="section-block"><h3>Renewal email</h3>' +
            '<p class="sim-label">Simulated AI draft. This text is filled from a template in the browser. It is not a live model, and it is not sent.</p>' +
            '<label class="muted" for="renewal-draft">Draft the producer can edit</label>' +
            '<textarea class="draft" id="renewal-draft" data-field="renewal-draft" data-id="' + renewal.id + '">' + esc(renewalDraftText(state, renewal)) + "</textarea>" +
            '<div class="row-actions">' +
              '<button type="button" class="btn btn-primary" data-act="copy-renewal" data-id="' + renewal.id + '">Copy draft</button>' +
              '<button type="button" class="btn btn-ghost" data-act="restore-renewal" data-id="' + renewal.id + '"' + (renewal.draftOverride == null ? " disabled" : "") + ">Restore template</button>" +
              '<span class="save-hint"></span>' +
            "</div>" +
          "</section>" +
          '<p class="muted" style="margin-top:16px">Contact ' + esc(client.contact) + " · " + esc(client.email) + " · " + esc(client.phone) + "</p>" +
        "</div>" +
      "</aside>"
    );
  }

  function renderCois(view, route, now) {
    view.innerHTML =
      '<header class="page-head"><h1>COI requests</h1><p class="lede">Incoming certificate requests. Open one to see a draft filled from the policy. Approve &amp; mark sent only updates this device.</p></header>' +
      '<div class="toolbar">' +
        '<input class="search" id="coi-search" type="search" placeholder="Search holder, client, or job" value="' + esc(ui.coiQuery) + '" aria-label="Search certificate requests">' +
        '<div class="chips">' +
          chip("#coi/filter/open", "Open", ui.coiFilter === "open") +
          chip("#coi/filter/sent", "Sent", ui.coiFilter === "sent") +
          chip("#coi/filter/all", "All", ui.coiFilter === "all") +
        "</div>" +
      '</div><div class="stack" id="coi-list"></div>' +
      panelShell(route, "coi");
    paintCoiList(now);
    if (route.id) fillPanel(coiPanel(route.id, now));
  }

  function paintCoiList(now) {
    var list = document.getElementById("coi-list");
    if (!list) return;
    var rows = state.cois.filter(function (coi) {
      if (ui.coiFilter === "sent" && coi.status !== "sent") return false;
      if (ui.coiFilter === "open" && coi.status === "sent") return false;
      var client = clientById(state, coi.clientId);
      return matches(ui.coiQuery, [coi.holderName, coi.requesterName, coi.job, client.name, coi.note]);
    }).slice().sort(function (a, b) {
      var as = a.status === "sent" ? 1 : 0;
      var bs = b.status === "sent" ? 1 : 0;
      if (as !== bs) return as - bs;
      return daysUntil(a.needed, now) - daysUntil(b.needed, now);
    });
    if (!rows.length) {
      list.innerHTML = '<p class="empty">No certificate requests match.</p>';
      return;
    }
    list.innerHTML = rows.map(function (coi) {
      var client = clientById(state, coi.clientId);
      var badge = coi.status === "sent" ? "badge-sent" : "badge-new";
      var label = coi.status === "sent" ? "Sent" : "Inbox";
      var selected = location.hash === "#coi/" + coi.id ? " is-selected" : "";
      return '<a class="list-card' + selected + '" href="#coi/' + coi.id + '">' +
        '<span class="list-top"><span class="badge ' + badge + '">' + label + "</span><span class=\"muted\">" + esc(dueLabel(coi.needed, now).replace("Due", "Needed").replace("overdue", "past needed date")) + "</span></span>" +
        "<strong>" + esc(coi.holderName) + "</strong>" +
        '<span class="muted">' + esc(client.name) + " · " + esc(coi.job) + "</span>" +
      "</a>";
    }).join("");
  }

  function requestedLine(on, label) {
    return '<li class="' + (on ? "is-on" : "") + '">' + esc(label) + " — " + (on ? "requested" : "not requested") + "</li>";
  }

  function coiPanel(id, now) {
    var coi = coiById(state, id);
    if (!coi) return missingPanel("coi", "That certificate request");
    var policy = policyById(state, coi.policyId);
    var client = clientById(state, coi.clientId);
    var coverageRows = [];
    policy.coverages.forEach(function (coverage) {
      coverage.rows.forEach(function (row, index) {
        coverageRows.push("<tr><td>" + (index === 0 ? esc(coverage.kind) : "") + "</td><td class=\"mono\">" + (index === 0 ? esc(coverage.policyNumber) : "") + "</td><td>" + esc(row[0]) + "</td><td>" + esc(row[1]) + "</td></tr>");
      });
    });
    var asks = [];
    if (coi.additionalInsured) asks.push("additional insured status");
    if (coi.waiver) asks.push("a waiver of subrogation");
    if (coi.primary) asks.push("primary and noncontributory wording");
    if (coi.mortgagee) asks.push("the holder shown as mortgagee / certificate holder");
    var description = client.legalName + " — " + policy.line + " " + policy.policyNumber + ". " + coi.job + ".";
    if (asks.length) {
      description += " The requester asked for " + asks.join(", ") + ". This preview records the request. It does not show that the policy grants it.";
    }
    var action = coi.status === "sent"
      ? '<button type="button" class="btn btn-ghost" data-act="undo-coi" data-id="' + coi.id + '">Undo sent mark</button><span class="muted">Marked sent ' + esc(formatDate(coi.sentOn)) + " by " + esc(state.agency.producer) + ". Nothing was emailed.</span>"
      : '<button type="button" class="btn btn-primary" data-act="send-coi" data-id="' + coi.id + '">Approve &amp; mark sent</button><span class="muted">Simulated. Updates this sample record only.</span>';
    return (
      '<a class="scrim" tabindex="-1" href="' + listHref("coi") + '" aria-label="Close certificate"></a>' +
      '<aside class="panel" role="region" aria-labelledby="panel-title">' +
        '<div class="panel-top"><h2 id="panel-title">' + esc(coi.holderName) + '</h2><a class="btn btn-ghost" href="' + listHref("coi") + '">Close</a></div>' +
        '<div class="panel-body">' +
          '<p class="meta-line">' + esc(client.name) + " · requested by " + esc(coi.requesterName) + " · " + esc(coi.requesterEmail) + "</p>" +
          '<div class="facts">' +
            "<div class=\"fact\"><span>Received</span><strong>" + esc(formatDate(coi.received)) + "</strong></div>" +
            "<div class=\"fact\"><span>Needed</span><strong>" + esc(formatDate(coi.needed)) + "</strong></div>" +
            "<div class=\"fact\"><span>Status</span><strong>" + (coi.status === "sent" ? "Sent" : "Inbox") + "</strong></div>" +
          "</div>" +
          "<p>" + esc(coi.note) + "</p>" +
          '<div class="row-actions">' + action + "</div>" +
          '<section class="section-block"><h3>Draft certificate</h3>' +
            '<p class="sim-label">Auto-filled from the sample policy. Not an ACORD form. Not issued.</p>' +
            '<article class="cert">' +
              '<div class="watermark" aria-hidden="true">SAMPLE</div>' +
              '<p class="cert-kicker">Sample preview · not an ACORD form · not a licensed agency</p>' +
              '<header class="cert-head"><div><strong>' + esc(state.agency.name) + '</strong><div>Draft certificate of liability insurance</div></div><div>Draft date<br><strong>' + esc(formatLong(now)) + "</strong></div></header>" +
              '<div class="cert-grid">' +
                "<section><h3>Producer</h3><p>" + esc(state.agency.name) + "<br>" + esc(state.agency.lines.join(", ")) + "<br>" + esc(state.agency.phone) + "</p></section>" +
                "<section><h3>Insured</h3><p>" + esc(client.legalName) + "<br>" + esc(client.address.join(", ")) + "</p></section>" +
                "<section><h3>Certificate holder</h3><p>" + esc(coi.holderName) + "<br>" + esc(coi.holderAddress.join(", ")) + "</p></section>" +
                "<section><h3>Insurer</h3><p>Insurer A · " + esc(policy.carrier) + "<br><span class=\"muted\">NAIC number omitted in this sample</span></p></section>" +
              "</div>" +
              '<div class="table-scroll cert-table"><table><thead><tr><th>Coverage</th><th>Policy number</th><th>Limit</th><th>Amount</th></tr></thead><tbody>' +
                coverageRows.join("") +
              "</tbody></table></div>" +
              '<p class="muted" style="margin-top:8px">Policy term on this draft: ' + esc(formatDate(minusOneYear(policy.expiration))) + " to " + esc(formatDate(policy.expiration)) + ".</p>" +
              '<section class="cert-desc" style="margin-top:10px"><h3>Description of operations</h3><p>' + esc(description) + "</p>" +
                "<ul class=\"req-list\">" +
                  requestedLine(coi.additionalInsured, "Additional insured") +
                  requestedLine(coi.waiver, "Waiver of subrogation") +
                  requestedLine(coi.primary, "Primary and noncontributory") +
                  requestedLine(!!coi.mortgagee, "Mortgagee / certificate holder") +
                "</ul>" +
              "</section>" +
              '<p class="cert-foot">Authorized representative: unsigned. ' + esc(state.agency.producer) + " has not signed this draft. Marking it sent in RenewDesk does not issue a certificate and does not email " + esc(coi.holderName) + ".</p>" +
            "</article>" +
          "</section>" +
        "</div>" +
      "</aside>"
    );
  }

  function renderTasks(view, route, now) {
    view.innerHTML =
      '<header class="page-head"><h1>Service tasks</h1><p class="lede">Endorsements, ID cards, billing, and coverage questions. Each one has a simulated reply you can edit before you change the status.</p></header>' +
      '<div class="toolbar">' +
        '<input class="search" id="task-search" type="search" placeholder="Search subject or client" value="' + esc(ui.taskQuery) + '" aria-label="Search tasks">' +
        '<div class="chips">' +
          chip("#tasks/filter/open", "Open work", ui.taskFilter === "open") +
          chip("#tasks/filter/overdue", "Overdue", ui.taskFilter === "overdue") +
          chip("#tasks/filter/waiting", "Waiting", ui.taskFilter === "waiting") +
          chip("#tasks/filter/done", "Done", ui.taskFilter === "done") +
          chip("#tasks/filter/all", "All", ui.taskFilter === "all") +
        "</div>" +
      '</div><div class="stack" id="task-list"></div>' +
      panelShell(route, "tasks");
    paintTaskList(now);
    if (route.id) fillPanel(taskPanel(route.id, now));
  }

  function taskVisible(task, now) {
    if (ui.taskFilter === "all") return true;
    if (ui.taskFilter === "done") return task.status === "done";
    if (ui.taskFilter === "waiting") return task.status === "waiting";
    if (ui.taskFilter === "overdue") return task.status !== "done" && daysUntil(task.due, now) < 0;
    return task.status !== "done";
  }

  function paintTaskList(now) {
    var list = document.getElementById("task-list");
    if (!list) return;
    var rows = state.tasks.filter(function (task) {
      if (!taskVisible(task, now)) return false;
      var client = clientById(state, task.clientId);
      return matches(ui.taskQuery, [task.subject, task.type, task.request, client.name, task.fromName]);
    }).slice().sort(function (a, b) {
      var ad = a.status === "done" ? 1 : 0;
      var bd = b.status === "done" ? 1 : 0;
      if (ad !== bd) return ad - bd;
      return daysUntil(a.due, now) - daysUntil(b.due, now);
    });
    if (!rows.length) {
      list.innerHTML = '<p class="empty">No tasks match.</p>';
      return;
    }
    list.innerHTML = rows.map(function (task) {
      var client = clientById(state, task.clientId);
      var overdue = task.status !== "done" && daysUntil(task.due, now) < 0;
      var badge = task.status === "done" ? "badge-done" : task.status === "waiting" ? "badge-waiting" : overdue ? "badge-overdue" : "badge-open";
      var label = task.status === "done" ? "Done" : task.status === "waiting" ? "Waiting" : overdue ? "Overdue" : "Open";
      return '<a class="list-card' + (overdue ? " is-overdue" : "") + '" href="#tasks/' + task.id + '">' +
        '<span class="list-top"><span class="badge ' + badge + '">' + label + '</span><span class="muted">' + esc(dueLabel(task.due, now)) + "</span></span>" +
        "<strong>" + esc(task.subject) + "</strong>" +
        '<span class="muted">' + esc(task.type) + " · " + esc(client.name) + "</span>" +
      "</a>";
    }).join("");
  }

  function taskPanel(id, now) {
    var task = taskById(state, id);
    if (!task) return missingPanel("tasks", "That task");
    var client = clientById(state, task.clientId);
    var policy = policyById(state, task.policyId);
    var overdue = task.status !== "done" && daysUntil(task.due, now) < 0;
    var buttons = "";
    if (task.status !== "waiting" && task.status !== "done") {
      buttons += '<button type="button" class="btn btn-ghost" data-act="task-status" data-id="' + task.id + '" data-status="waiting">Mark waiting on carrier</button>';
    }
    if (task.status !== "done") {
      buttons += '<button type="button" class="btn btn-primary" data-act="task-status" data-id="' + task.id + '" data-status="done">Mark done</button>';
    }
    if (task.status !== "open") {
      buttons += '<button type="button" class="btn btn-ghost" data-act="task-status" data-id="' + task.id + '" data-status="open">Reopen</button>';
    }
    return (
      '<a class="scrim" tabindex="-1" href="' + listHref("tasks") + '" aria-label="Close task"></a>' +
      '<aside class="panel" role="region" aria-labelledby="panel-title">' +
        '<div class="panel-top"><h2 id="panel-title">' + esc(task.subject) + '</h2><a class="btn btn-ghost" href="' + listHref("tasks") + '">Close</a></div>' +
        '<div class="panel-body">' +
          '<p class="meta-line"><span class="badge ' + (overdue ? "badge-overdue" : "badge-open") + '">' + esc(task.type) + "</span> " + esc(client.name) + "</p>" +
          '<div class="facts">' +
            "<div class=\"fact\"><span>From</span><strong>" + esc(task.fromName) + "</strong></div>" +
            "<div class=\"fact\"><span>Received</span><strong>" + esc(formatDate(task.received)) + "</strong></div>" +
            "<div class=\"fact\"><span>Due</span><strong>" + esc(dueLabel(task.due, now)) + "</strong></div>" +
          "</div>" +
          "<p class=\"muted\">" + esc(task.fromEmail) + " · " + esc(policy.line) + " · <span class=\"mono\">" + esc(policy.policyNumber) + "</span> · " + esc(policy.carrier) + "</p>" +
          '<h3 class="section-block">Request</h3><pre class="request">' + esc(task.request) + "</pre>" +
          '<div class="row-actions">' + buttons + "</div>" +
          '<section class="section-block"><h3>Suggested reply</h3>' +
            '<p class="sim-label">Simulated AI draft. This reply is a template filled from the request and the policy. It is not a live model, and it is not sent.</p>' +
            '<label class="muted" for="task-draft">Draft you can edit</label>' +
            '<textarea class="draft" id="task-draft" data-field="task-draft" data-id="' + task.id + '">' + esc(taskDraftText(state, task)) + "</textarea>" +
            '<div class="row-actions">' +
              '<button type="button" class="btn btn-primary" data-act="copy-task" data-id="' + task.id + '">Copy draft</button>' +
              '<button type="button" class="btn btn-ghost" data-act="restore-task" data-id="' + task.id + '"' + (task.draftOverride == null ? " disabled" : "") + ">Restore template</button>" +
              '<span class="save-hint"></span>' +
            "</div>" +
          "</section>" +
        "</div>" +
      "</aside>"
    );
  }

  function renderClients(view, route, now) {
    var lineOptions = ['<option value="all">All lines</option>'].concat(LINES.map(function (line) {
      return '<option value="' + esc(line) + '"' + (ui.clientLine === line ? " selected" : "") + ">" + esc(line) + "</option>";
    })).join("");
    view.innerHTML =
      '<header class="page-head"><h1>Clients and policies</h1><p class="lede">The fictional book behind the desk. Search by client, contact, carrier, or policy number.</p></header>' +
      '<div class="filters">' +
        '<input class="search" id="client-search" type="search" placeholder="Search the book" value="' + esc(ui.clientQuery) + '" aria-label="Search clients">' +
        '<select class="select" id="client-line" aria-label="Filter by line">' + lineOptions + "</select>" +
        '<select class="select" id="client-book" aria-label="Filter by renewal status">' +
          option("all", "All clients", ui.clientBook) +
          option("due", "Due in 90 days", ui.clientBook) +
          option("pipeline", "Still in the pipeline", ui.clientBook) +
          option("renewed", "Has a renewed policy", ui.clientBook) +
          option("lost", "Has a lost renewal", ui.clientBook) +
        "</select>" +
      '</div><div id="client-list"></div>' +
      panelShell(route, "clients");
    paintClientList(now);
    if (route.id) fillPanel(clientPanel(route.id, now));
  }

  function option(value, label, current) {
    return '<option value="' + value + '"' + (current === value ? " selected" : "") + ">" + esc(label) + "</option>";
  }

  function clientVisible(client, now) {
    var policies = policiesFor(state, client.id);
    if (ui.clientLine !== "all" && !policies.some(function (policy) { return policy.line === ui.clientLine; })) return false;
    var bits = [client.name, client.legalName, client.contact, client.email, client.city, client.kind];
    policies.forEach(function (policy) {
      bits.push(policy.line, policy.carrier, policy.policyNumber, policy.detail);
    });
    if (!matches(ui.clientQuery, bits)) return false;
    if (ui.clientBook === "all") return true;
    var renewals = policies.map(function (policy) { return renewalForPolicy(state, policy.id); }).filter(Boolean);
    if (ui.clientBook === "due") return renewals.some(function (renewal) { return countsAsDue(renewal, policyById(state, renewal.policyId), now); });
    if (ui.clientBook === "pipeline") return renewals.some(function (renewal) { return !isClosed(renewal); });
    if (ui.clientBook === "renewed") return renewals.some(function (renewal) { return renewal.stage === "renewed"; });
    if (ui.clientBook === "lost") return renewals.some(function (renewal) { return renewal.stage === "lost"; });
    return true;
  }

  function openWorkCount(clientId) {
    var count = 0;
    state.renewals.forEach(function (renewal) {
      var policy = policyById(state, renewal.policyId);
      if (policy && policy.clientId === clientId && !isClosed(renewal)) count += 1;
    });
    state.cois.forEach(function (coi) { if (coi.clientId === clientId && coi.status !== "sent") count += 1; });
    state.tasks.forEach(function (task) { if (task.clientId === clientId && task.status !== "done") count += 1; });
    return count;
  }

  function paintClientList(now) {
    var list = document.getElementById("client-list");
    if (!list) return;
    var rows = state.clients.filter(function (client) { return clientVisible(client, now); }).slice().sort(function (a, b) {
      var ap = policiesFor(state, a.id);
      var bp = policiesFor(state, b.id);
      var ae = ap.reduce(function (min, policy) { return policy.expiration < min ? policy.expiration : min; }, "9999");
      var be = bp.reduce(function (min, policy) { return policy.expiration < min ? policy.expiration : min; }, "9999");
      return ae < be ? -1 : 1;
    });
    if (!rows.length) {
      list.innerHTML = '<p class="empty">No clients match that search.</p>';
      return;
    }
    var body = rows.map(function (client) {
      var policies = policiesFor(state, client.id);
      var premium = policies.reduce(function (sum, policy) { return sum + policy.premium; }, 0);
      var next = policies.slice().sort(function (a, b) { return a.expiration < b.expiration ? -1 : 1; })[0];
      var open = openWorkCount(client.id);
      return '<a class="client-row" href="#clients/' + client.id + '">' +
        '<span class="wide"><strong>' + esc(client.name) + '</strong><span class="muted">' + esc(client.kind) + " · " + esc(client.city) + "</span></span>" +
        "<span>" + esc(client.contact) + "<br><span class=\"muted\">" + esc(policies.map(function (policy) { return policy.line; }).join(", ")) + "</span></span>" +
        '<span class="prem">' + money(premium) + "</span>" +
        "<span>" + esc(formatDate(next.expiration)) + "</span>" +
        "<span>" + open + " open</span>" +
      "</a>";
    }).join("");
    list.innerHTML = '<div class="head-row"><span>Client</span><span>Contact / lines</span><span>Premium</span><span>Next expiration</span><span>Open</span></div><div class="client-list">' + body + "</div>";
  }

  function clientPanel(id, now) {
    var client = clientById(state, id);
    if (!client) return missingPanel("clients", "That client");
    var policies = policiesFor(state, client.id);
    var policyHtml = policies.map(function (policy) {
      var renewal = renewalForPolicy(state, policy.id);
      var link = renewal
        ? '<a href="#renewals/' + renewal.id + '">' + esc(stageLabel(renewal.stage)) + " · " + esc(whenLabel(renewal, policy, now)) + "</a>"
        : '<span class="muted">No renewal on the board</span>';
      return "<tr><td><strong>" + esc(policy.line) + "</strong><br><span class=\"muted\">" + esc(policy.detail) + "</span></td><td>" + esc(policy.carrier) + "<br><span class=\"mono\">" + esc(policy.policyNumber) + "</span></td><td class=\"num\">" + money(policy.premium) + "</td><td>" + esc(formatDate(policy.expiration)) + "<br>" + link + "</td></tr>";
    }).join("");
    var coiLinks = state.cois.filter(function (coi) { return coi.clientId === client.id; }).map(function (coi) {
      return '<li><a href="#coi/' + coi.id + '">' + esc(coi.holderName) + "</a> · " + (coi.status === "sent" ? "sent" : "open") + "</li>";
    }).join("") || "<li class=\"muted\">No certificate requests.</li>";
    var taskLinks = state.tasks.filter(function (task) { return task.clientId === client.id; }).map(function (task) {
      return '<li><a href="#tasks/' + task.id + '">' + esc(task.subject) + "</a> · " + esc(task.status) + "</li>";
    }).join("") || "<li class=\"muted\">No service tasks.</li>";
    return (
      '<a class="scrim" tabindex="-1" href="#clients" aria-label="Close client"></a>' +
      '<aside class="panel" role="region" aria-labelledby="panel-title">' +
        '<div class="panel-top"><h2 id="panel-title">' + esc(client.name) + '</h2><a class="btn btn-ghost" href="#clients">Close</a></div>' +
        '<div class="panel-body">' +
          '<p class="meta-line">' + esc(client.legalName) + " · " + esc(client.kind) + "</p>" +
          '<div class="facts">' +
            "<div class=\"fact\"><span>Contact</span><strong>" + esc(client.contact) + "</strong><span>" + esc(client.role) + "</span></div>" +
            "<div class=\"fact\"><span>Email</span><strong>" + esc(client.email) + "</strong></div>" +
            "<div class=\"fact\"><span>Phone</span><strong>" + esc(client.phone) + "</strong></div>" +
          "</div>" +
          "<p>" + esc(client.address.join(", ")) + "</p>" +
          '<section class="section-block"><h3>Policies</h3><div class="table-scroll"><table><thead><tr><th>Line</th><th>Carrier</th><th class="num">Premium</th><th>Expiration</th></tr></thead><tbody>' + policyHtml + "</tbody></table></div></section>" +
          '<div class="split"><section class="card"><h2>Certificates</h2><ul>' + coiLinks + '</ul></section><section class="card"><h2>Tasks</h2><ul>' + taskLinks + "</ul></section></div>" +
        "</div>" +
      "</aside>"
    );
  }

  function missingPanel(routeName, label) {
    return '<a class="scrim" tabindex="-1" href="#' + routeName + '" aria-label="Close"></a><aside class="panel"><div class="panel-top"><h2 id="panel-title">' + esc(label) + ' is not in the sample book.</h2><a class="btn btn-ghost" href="#' + routeName + '">Close</a></div><div class="panel-body"><p>The link does not match a record in this fictional book.</p></div></aside>';
  }

  function panelShell(route) {
    return route.id ? '<div id="panel-root"></div>' : "";
  }

  function fillPanel(html) {
    var root = document.getElementById("panel-root");
    if (root) root.innerHTML = html;
  }

  function render(route) {
    var now = new Date();
    var view = document.getElementById("view");
    if (!view) return;
    paintCounts(now);
    highlightNav(route);
    document.title = (route.name === "dashboard" ? "Dashboard" : route.name === "renewals" ? "Renewals" : route.name === "coi" ? "COI requests" : route.name === "tasks" ? "Service tasks" : "Clients") + " · RenewDesk";
    document.body.classList.toggle("panel-open", !!route.id);
    if (route.name === "dashboard") renderDashboard(view, now);
    else if (route.name === "renewals") renderRenewals(view, route, now);
    else if (route.name === "coi") renderCois(view, route, now);
    else if (route.name === "tasks") renderTasks(view, route, now);
    else renderClients(view, route, now);
  }

  function rerender(keepFocusSelector) {
    var panel = document.querySelector(".panel-body");
    var scroll = panel ? panel.scrollTop : 0;
    render(parseRoute());
    var next = document.querySelector(".panel-body");
    if (next) next.scrollTop = scroll;
    if (keepFocusSelector) {
      var el = document.querySelector(keepFocusSelector);
      if (el) el.focus();
    }
  }

  function copyText(text, textarea) {
    function selected() {
      if (textarea) {
        textarea.focus();
        textarea.select();
      }
      toast("Draft selected. Use Ctrl+C or Command+C to copy. Nothing was sent.");
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        toast("Draft copied. Nothing was sent.");
      }, selected);
      return;
    }
    selected();
  }

  function setNav(open) {
    var sidebar = document.getElementById("sidebar");
    var scrim = document.getElementById("nav-scrim");
    var button = document.getElementById("menu-btn");
    if (!sidebar || !scrim || !button) return;
    sidebar.classList.toggle("is-open", open);
    scrim.hidden = !open;
    button.setAttribute("aria-expanded", open ? "true" : "false");
    document.body.classList.toggle("nav-open", open);
  }

  function fitChrome() {
    var banner = document.getElementById("banner");
    if (!banner) return;
    document.documentElement.style.setProperty("--banner-h", banner.offsetHeight + "px");
  }

  function openModal() {
    var modal = document.getElementById("modal");
    modal.hidden = false;
    document.getElementById("modal-cancel").focus();
  }

  function closeModal() {
    document.getElementById("modal").hidden = true;
  }

  function onRoute(fromHash) {
    var route = parseRoute();
    if (!route.id) {
      if (route.name === "tasks") ui.taskFilter = route.filter || "open";
      if (route.name === "coi") ui.coiFilter = route.filter || "open";
    }
    setNav(false);
    render(route);
    if (fromHash) {
      var target = document.getElementById("panel-title") || document.querySelector("#view h1");
      if (target) {
        target.setAttribute("tabindex", "-1");
        target.focus();
      }
    }
  }

  function init() {
    var loaded = loadState();
    if (loaded) state = loaded;
    else {
      state = createSample(new Date());
      saveState();
    }
    fitChrome();
    window.addEventListener("resize", function () {
      fitChrome();
      if (window.innerWidth > 860) setNav(false);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitChrome);
    window.addEventListener("hashchange", function () { onRoute(true); });

    document.getElementById("menu-btn").addEventListener("click", function () {
      var open = document.getElementById("menu-btn").getAttribute("aria-expanded") === "true";
      setNav(!open);
    });
    document.getElementById("nav-scrim").addEventListener("click", function () { setNav(false); });
    document.getElementById("reset-open").addEventListener("click", openModal);
    document.getElementById("modal-cancel").addEventListener("click", closeModal);
    document.getElementById("modal").addEventListener("click", function (event) {
      if (event.target.id === "modal") closeModal();
    });
    document.getElementById("modal-confirm").addEventListener("click", function () {
      try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* keep going with a fresh book in memory */ }
      state = createSample(new Date());
      saveState();
      closeModal();
      toast("Sample book restored on this device.");
      if ((location.hash || "#dashboard") !== "#dashboard") location.hash = "dashboard";
      else render(parseRoute());
    });

    document.body.addEventListener("input", function (event) {
      var target = event.target;
      if (target.id === "renewal-search") { ui.renewalQuery = target.value; paintRenewalBoard(new Date()); return; }
      if (target.id === "renewal-stage") { ui.renewalStage = target.value; paintRenewalBoard(new Date()); return; }
      if (target.id === "coi-search") { ui.coiQuery = target.value; paintCoiList(new Date()); return; }
      if (target.id === "task-search") { ui.taskQuery = target.value; paintTaskList(new Date()); return; }
      if (target.id === "client-search") { ui.clientQuery = target.value; paintClientList(new Date()); return; }
      if (target.id === "client-line") { ui.clientLine = target.value; paintClientList(new Date()); return; }
      if (target.id === "client-book") { ui.clientBook = target.value; paintClientList(new Date()); return; }
      if (target.getAttribute("data-field") === "renewal-draft") {
        var renewal = renewalById(state, target.getAttribute("data-id"));
        if (!renewal) return;
        renewal.draftOverride = target.value;
        saveState();
        var hint = target.parentNode.querySelector(".save-hint");
        if (hint) hint.textContent = "Saved on this device";
        var restore = document.querySelector('[data-act="restore-renewal"]');
        if (restore) restore.disabled = false;
      }
      if (target.getAttribute("data-field") === "task-draft") {
        var task = taskById(state, target.getAttribute("data-id"));
        if (!task) return;
        task.draftOverride = target.value;
        saveState();
        var taskHint = target.parentNode.querySelector(".save-hint");
        if (taskHint) taskHint.textContent = "Saved on this device";
        var taskRestore = document.querySelector('[data-act="restore-task"]');
        if (taskRestore) taskRestore.disabled = false;
      }
    });

    document.body.addEventListener("click", function (event) {
      var origin = event.target.nodeType === 1 ? event.target : event.target.parentElement;
      var button = origin && origin.closest ? origin.closest("[data-act]") : null;
      if (!button) return;
      var act = button.getAttribute("data-act");
      var id = button.getAttribute("data-id");
      if (act === "stage") {
        var renewal = renewalById(state, id);
        var nextStage = button.getAttribute("data-stage");
        if (!renewal || !STAGES.some(function (stage) { return stage.id === nextStage; })) return;
        renewal.stage = nextStage;
        saveState();
        toast("Stage saved on this device.");
        rerender('.stage-btn[data-stage="' + nextStage + '"]');
      } else if (act === "restore-renewal") {
        var item = renewalById(state, id);
        if (!item) return;
        item.draftOverride = null;
        saveState();
        toast("Template restored.");
        rerender();
      } else if (act === "copy-renewal") {
        var source = renewalById(state, id);
        copyText(renewalDraftText(state, source), document.getElementById("renewal-draft"));
      } else if (act === "send-coi") {
        var coi = coiById(state, id);
        if (!coi) return;
        coi.status = "sent";
        coi.sentOn = formatISO(new Date());
        saveState();
        toast("Marked sent in this demo. Nothing was emailed.");
        rerender();
      } else if (act === "undo-coi") {
        var sent = coiById(state, id);
        if (!sent) return;
        sent.status = "new";
        sent.sentOn = null;
        saveState();
        toast("Returned to the inbox.");
        rerender();
      } else if (act === "task-status") {
        var task = taskById(state, id);
        var status = button.getAttribute("data-status");
        if (!task || ["open", "waiting", "done"].indexOf(status) === -1) return;
        task.status = status;
        saveState();
        toast("Task updated on this device.");
        rerender();
      } else if (act === "restore-task") {
        var draftTask = taskById(state, id);
        if (!draftTask) return;
        draftTask.draftOverride = null;
        saveState();
        toast("Template restored.");
        rerender();
      } else if (act === "copy-task") {
        var copyTask = taskById(state, id);
        copyText(taskDraftText(state, copyTask), document.getElementById("task-draft"));
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!document.getElementById("modal").hidden) { closeModal(); return; }
      if (document.body.classList.contains("nav-open")) { setNav(false); return; }
      var route = parseRoute();
      if (route.id) location.hash = listHref(route.name).replace(/^#/, "");
    });

    onRoute(false);
  }

  globalThis.RenewDesk = {
    createSample: createSample,
    computeKpis: computeKpis,
    buildRenewalDraft: buildRenewalDraft,
    buildTaskReply: buildTaskReply,
    daysUntil: daysUntil
  };

  if (typeof document !== "undefined") init();
})();
