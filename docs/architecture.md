# Architecture

TMR predicts which homeowners are likely to list their property 90 to 365 days out. A FastAPI + PostgreSQL backend ingests public records, engineers features, and scores a LightGBM model; a Celery and Redis pipeline rescores the population nightly; a React, Vite and Tailwind dashboard surfaces prioritized lead queues.

## Flow

1. Ingest public records (sales, mortgages, permits, liens, divorce, probate).
2. Engineer features per property and owner.
3. Score the LightGBM model for seller probability, readiness, motivation and confidence.
4. Rescore nightly via Celery beat and re-rank tiered lead queues.
5. Serve ranked leads and per-property breakdowns to the dashboard.
