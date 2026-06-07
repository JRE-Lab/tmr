# TMR

**A predictive real-estate platform that identifies likely home sellers 90 to 365 days before they list.**

> **Status:** This repository documents TMR's architecture and module layout. The ingestion, feature, and modeling code is being ported in from an earlier prototype; the data model and pipeline below are stable. See the [Roadmap](#roadmap).

---

## Overview

TMR aggregates public records, engineers them into features, and scores a **LightGBM** model that estimates how likely a homeowner is to list their property in the next 90 to 365 days. A nightly pipeline rescores the population and re-ranks tiered lead queues, which are served to an agent-facing dashboard.

The model produces four interpretable outputs per property:

- **Seller probability** (will they list in the window)
- **Readiness** (how prepared the property and owner appear)
- **Motivation** (signals of a likely reason to move)
- **Confidence** (model certainty for this record)

## Data sources

Public records only: deed and sales records, mortgages and refinances, building permits, tax liens, divorce filings, and probate filings. See [Data and ethics](#data-and-ethics).

## Tech stack

| Layer | Choice |
|------|--------|
| Backend | Python, FastAPI, SQLAlchemy |
| Database | PostgreSQL 16 |
| ML | LightGBM, scikit-learn, pandas |
| Pipeline | Celery + Redis (nightly rescoring) |
| Frontend | React, Vite, Tailwind |

## Repository layout

```
tmr/
├── backend/
│   ├── app/
│   │   ├── main.py          FastAPI app
│   │   ├── api/             leads, scores, health
│   │   ├── core/            config + db
│   │   ├── models/          ORM models
│   │   ├── schemas/         Pydantic schemas
│   │   ├── ingest/          one module per public-records source
│   │   ├── features/        feature engineering + registry
│   │   ├── ml/              train, predict, model (LightGBM)
│   │   └── workers/         Celery app, nightly tasks, beat schedule
│   ├── alembic/             migrations
│   └── tests/
├── frontend/                React + Vite + Tailwind dashboard
│   └── src/                 LeadQueue, ScoreCard, FilterBar, Dashboard
└── docs/                    architecture notes
```

## How it works

1. Ingest public records per source into PostgreSQL.
2. Engineer features per property and owner.
3. Score the LightGBM model for probability, readiness, motivation, and confidence.
4. Rescore nightly via Celery beat and re-rank tiered lead queues.
5. Serve ranked leads and per-property breakdowns to the dashboard.

## Quickstart

```bash
cd backend
cp .env.example .env
docker compose up -d            # Postgres + Redis
pip install -e .
uvicorn app.main:app --reload   # API
celery -A app.workers.celery_app worker -B   # nightly rescoring
```

```bash
cd frontend && npm install && npm run dev
```

## Data and ethics

TMR uses **publicly available records only**. It is intended as a lead-prioritization aid for licensed real-estate professionals, not for automated decisions about individuals. It should be used in line with fair-housing law and applicable privacy and consumer-protection rules, and it deliberately avoids protected-class attributes as model features.

## Roadmap

- [ ] Port ingestion modules per public-records source
- [ ] Port feature engineering and the feature registry
- [ ] Train and version the LightGBM model
- [ ] Nightly Celery rescoring pipeline
- [ ] Dashboard: lead queue and score breakdowns
- [ ] Calibration and fairness checks on model outputs

## License

[MIT](LICENSE)
