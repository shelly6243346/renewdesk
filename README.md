# RenewDesk

Never lose a renewal to a missed email again.

RenewDesk is a servicing desk for small independent property and casualty agencies. It runs the renewal pipeline, certificate of insurance requests, and everyday client tasks. A person on the desk approves every send. This repository is a static demo: a fictional agency, simulated drafts, and no server.

![RenewDesk marketing page, from the hero through pricing, FAQ, and the waitlist](docs/renewdesk-landing.png)

## Pain point

A small agency rarely loses a renewal because nobody knew the expiration. The date is on the book. The reply is in a shared inbox, under a stack of unrelated mail, and nobody owns it. The same desk is also issuing certificates for job sites, answering billing questions, and cutting ID cards. The 60-day remarket does not start, and the account leaves quietly.

## Target users

Independent P&C agencies of about 3 to 25 people: the producer, the account manager, and the person who actually answers the certificate email. The demo book is an eight-person shop, Northline Insurance Agency in Portland, Maine. Clients, carriers, quotes, and prices in the app are fictional.

Larger brokerages that want a long implementation are not the audience. RenewDesk is the simple, self-serve desk for the smallest agencies.

## Why it's fundable now

Investors are funding AI for brokerage sales and servicing. The companies below are building for brokerages that can take on a product rollout. The 3-to-25-person agency still needs something it can open and use, with a person approving the renewal note, the certificate, and the client reply.

- On March 31, 2026, Cara raised an $8 million seed to help brokerages automate sales and servicing, including certificate of insurance generation and client requests. [Cara raises $8 million (PR Newswire)](https://www.prnewswire.com/news-releases/cara-raises-8-million-to-help-every-insurance-brokerage-grow-its-book-302730002.html)
- On May 13, 2026, Outmarket AI raised a $17 million Series A for AI workflows for insurance brokerages connected to agency management systems. That announcement reports 250+ brokerages using it. [Outmarket AI raises $17M Series A (PR Newswire)](https://www.prnewswire.com/news-releases/outmarket-ai-raises-17m-series-a-to-power-the-intelligence-era-of-insurance-302770379.html)
- On September 30, 2026, the Big "I" (IndependentAgent.com) noted that Outmarket works with 300+ independent agencies and announced a $34.5 million Series B. [Outmarket AI joins ACT (Independent Agent)](https://www.independentagent.com/news/outmarket-ai-joins-act/)
- On November 10, 2026, ancep raised $8.5 million, led by Creandum with Kleiner Perkins, for AI agents for commercial insurance brokers. [ancep raise](https://ancep.com/blog/raise)
- Covera, in Y Combinator Fall 2026, builds AI agents for independent P&C agencies and brokers, covering quoting, proposals, and servicing. [Y Combinator Fall 2026 companies (Extruct)](https://www.extruct.ai/data-room/ycombinator-companies-f26/)

RenewDesk sits beside that wave as the plain option for the smallest shops: one book, three lanes of work (renewals, certificates, service), and a human still on the send button. The demo is self-serve on purpose. Open the page and the fictional book is already there.

## How to run

No build step, no npm install, and no API key. Drafts are templates in the browser. They are labeled simulated.

**On your computer.** Open `index.html` in a browser (a `file://` address is fine). Use **Open the app** or go to `app/index.html`. Links are relative, so the marketing page, the app, `privacy.html`, and `terms.html` stay connected.

**On GitHub Pages.** With Pages set to publish the `main` branch from the site root:

https://shelly6243346.github.io/renewdesk/

The waitlist form checks name, work email, agency name, and agency size, then stores the signup in `localStorage` on that browser. Nothing is uploaded. Inside the app, stage changes, edited drafts, and “Approve & mark sent” also stay on the device. **Reset sample data** restores the fictional book and leaves waitlist entries alone. A banner on the desk reads: “Sample data — fictional agency, clients and carriers for demo purposes.”

The dashboard counts are computed from that book: renewals due (open stages expiring within 90 days), premium at risk (their current annual premium), open certificate requests (not marked sent), and overdue tasks.

![RenewDesk dashboard for the fictional Northline book: 9 renewals due, $133,100 premium at risk, 5 open certificate requests, 3 tasks overdue](docs/renewdesk-dashboard.png)

## Next steps

- Accounts, so more than one person can share a real book.
- A read-only connection to the agency management system the office already uses.
- Keep a person in front of every outbound email and every certificate. The demo already refuses to send anything.
- Replace the templates with a reviewed model, still behind that approval, and keep the “simulated” label off only when a live model is actually called.
- Replace `privacy.html` and `terms.html` with counsel-reviewed text. Both pages are placeholders.
- Publish GitHub Pages from the `main` branch root if the URL above is not serving this demo yet.
