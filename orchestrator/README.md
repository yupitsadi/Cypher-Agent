# Sentinel Orchestrator

TypeScript-based orchestrator for Sentinel-MCP autonomous security agent.

## Features

- **Gemini 1.5 Pro Integration**: 2M token context with strict safety settings
- **Multi-Agent System**: Planner, Executor, and Reviewer agents
- **Guardrail System**: Pre-execution validation with OPA policy enforcement
- **State Management**: Redis for hot state, PostgreSQL for audit logs
- **Resilience**: Retry logic with exponential backoff and circuit breakers
- **Health Monitoring**: Comprehensive health check endpoints

## Quick Start

### Install Dependencies

```bash
cd orchestrator
npm install
```

### Configure Environment

Create `.env` file:

```bash
cp ../.env.example .env
# Edit .env with your API keys
```

### Run in Development

```bash
npm run dev
```

### Build for Production

```bash
npm run build
npm start
```

## Architecture

```
src/
├── core/                 # Core components
│   ├── gemini-client.ts # Gemini 1.5 Pro wrapper
│   ├── state-manager.ts # Redis state management
│   ├── audit-logger.ts  # PostgreSQL audit logging
│   └── guardrail-monitor.ts # Pre-execution validation
├── agents/              # AI agents
│   ├── planner.ts      # Strategic planning
│   ├── executor.ts     # Tool execution (Phase 1 Part 3)
│   └── reviewer.ts     # Finding analysis
├── utils/               # Utilities
│   ├── logger.ts       # Winston logging
│   └── retry.ts        # Retry logic & circuit breakers
├── types/               # TypeScript definitions
│   └── index.ts
└── index.ts             # Main entry point
```

## API Endpoints

### Health Check
```bash
GET /health
```

### Create Session
```bash
POST /api/sessions
{
  "missionObjective": "Scan localhost for vulnerabilities",
  "allowedTargets": ["localhost", "127.0.0.1"],
  "permissions": {
    "aggressiveScansAllowed": false,
    "metasploitApproved": false
  }
}
```

### Get Session
```bash
GET /api/sessions/:sessionId
```

## Components

### Gemini Client
- Automatic retry on transient failures
- JSON response parsing
- Function calling support
- Streaming for long operations
- Safety settings: `BLOCK_LOW_AND_ABOVE` for dangerous content

### State Manager (Redis)
- Session lifecycle management
- Rate limiting (10 req/min)
- Audit log caching for OPA
- Pub/sub for real-time updates

### Audit Logger (PostgreSQL)
- Persistent audit trails
- Finding storage with CVSS scores
- Session tracking
- Report metadata

### Guardrail Monitor
- Target whitelist validation
- Rate limit enforcement
- Mission phase progression checks
- Permission validation
- OPA policy integration

### Retry Logic
- Exponential backoff with jitter
- Configurable max attempts
- Retryable error patterns
- Circuit breaker pattern

## Development

### Type Checking
```bash
npm run build
```

### Linting
```bash
npm run lint
```

### Formatting
```bash
npm run format
```

## Next Steps (Phase 1 Part 3)

- Implement Executor Agent
- Add MCP client integration
- Create tool execution wrappers
- Add mission orchestration loop

## Environment Variables

See [.env.example](../.env.example) for all required variables.

## License

MIT
