# OWNLY AI

Everything you buy. Finally organized.

OWNLY AI keeps track of an online purchase after it arrives: until when it can go back, whether the refund came, where the invoice is and how long the warranty runs. Germany first, then Europe.

**State:** working foundation, not online yet. What works and what does not: [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Start

You need Node.js 22 and Docker.

```bash
npm ci
npm run db:start
cp .env.example .env.local     # then add the "Publishable" key shown by: npm run db:status
npm run dev                    # http://localhost:3000
```

More, including AI, DHL and problems at the start: [docs/operations/setup.md](docs/operations/setup.md).

## Find your way

| Question | Read |
|---|---|
| Why this product? | [Opportunity](docs/research/opportunity-analysis.md), [competitors](docs/research/competitor-analysis.md), [positioning](docs/research/market-positioning.md) |
| What does it do? | [Requirements](docs/product/product-requirements.md), [scope](docs/product/mvp-scope.md) |
| How is it built? | [Architecture](docs/architecture/overview.md), [database](docs/architecture/database.md), [AI](docs/architecture/ai.md) |
| How does it look and why? | [Design system](docs/design/design-system.md) |
| Is it safe? | [Security](docs/security/security-model.md), [data protection](docs/security/data-protection.md) |
| How does it go online? | [Deployment](docs/operations/deployment.md) |
| What was decided? | [DECISIONS.md](DECISIONS.md) |
| What comes next? | [ROADMAP.md](ROADMAP.md), [TODO.md](TODO.md) |

Built with Next.js, TypeScript, Tailwind CSS and Supabase. AI is optional and off until a person allows it.
