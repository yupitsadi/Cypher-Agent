# Sentinel-MCP Infrastructure Setup

## Quick Start

### Prerequisites

- Docker 24.0+ with Compose V2
- Linux host with AppArmor support
- 4GB RAM minimum, 8GB recommended
- Gemini API key

### 1. Load Security Profiles

```bash
# Load AppArmor profile on host
sudo cp infrastructure/security/ctr-apparmor.profile /etc/apparmor.d/sentinel-mcp
sudo apparmor_parser -r /etc/apparmor.d/sentinel-mcp

# Verify
sudo aa-status | grep sentinel-mcp
```

### 2. Configure Environment

```bash
# Copy and edit environment file
cp .env.example .env

# Edit .env and add your API keys:
# - GEMINI_API_KEY
# - REDIS_PASSWORD
# - POSTGRES_PASSWORD
```

### 3. Start Services

```bash
# Build and start all services
docker compose up -d

# Check status
docker compose ps

# View logs
docker compose logs -f
```

### 4. Verify Installation

```bash
# Check services are healthy
docker compose ps | grep healthy

# Test OPA policy engine
curl http://localhost:8181/health

# Test API gateway
curl http://localhost/api/health
```

## Architecture Overview

```
┌─────────────────┐
│  API Gateway    │  ← Traefik with rate limiting
│  (Port 80/443)  │
└────────┬────────┘
         │
┌────────▼────────┐
│  Orchestrator   │  ← TypeScript + Gemini 1.5 Pro
│  (Port 3000)    │
└────────┬────────┘
         │
┌────────▼────────┐
│  MCP Server     │  ← Go gRPC server
│  (Port 50051)   │
└────────┬────────┘
         │
    ┌────▼─────┬──────────┬──────────┐
    │          │          │          │
┌───▼───┐  ┌──▼──┐  ┌───▼───┐  ┌───▼───┐
│ Redis │  │ PG  │  │  OPA  │  │Attacker│
└───────┘  └─────┘  └───────┘  └───────┘
```

## Network Topology

- **sentinel-control** (172.20.0.0/16): Internal only, control plane
- **sentinel-attack** (172.21.0.0/16): Attack tools network
- **sentinel-target** (172.22.0.0/16): Target environment

## Security Features

### Container Hardening
- ✅ Debian bookworm-slim base (not Kali)
- ✅ Distroless for Go binaries
- ✅ Non-root users (UID 1001)
- ✅ Read-only filesystems
- ✅ Capability dropping (CAP_DROP ALL)
- ✅ AppArmor + Seccomp profiles

### Network Isolation
- ✅ Isolated Docker networks
- ✅ Cilium network policies (for K8s)
- ✅ API gateway with rate limiting
- ✅ mTLS ready (Traefik)

### Policy Enforcement
- ✅ OPA policies for tool execution
- ✅ Target whitelist validation
- ✅ Rate limiting (10 req/min)
- ✅ Time-based restrictions

## Services

### Core Services

| Service | Port | Purpose |
|---------|------|---------|
| orchestrator | 3000 | TypeScript agent (Gemini) |
| mcp-server | 50051 | gRPC tool server |
| gateway | 80/443 | Traefik API gateway |

### Support Services

| Service | Port | Purpose |
|---------|------|---------|
| redis | 6379 | Session state cache |
| postgres | 5432 | Audit logs, findings |
| opa | 8181 | Policy engine |
| attacker | - | Security tools container |

## Configuration Files

### Infrastructure
- `docker-compose.yml` - Main orchestration
- `infrastructure/dockerfiles/` - Container definitions
- `.env.example` - Environment template

### Security
- `infrastructure/security/ctr-seccomp.json` - Syscall filtering
- `infrastructure/security/ctr-apparmor.profile` - Access control
- `infrastructure/opa/policies/sentinel.rego` - OPA rules

### Database
- `infrastructure/migrations/001_init.sql` - Schema

### Gateway
- `infrastructure/gateway/traefik.yml` - Gateway config
- `infrastructure/gateway/dynamic.yml` - Routes & middleware

### Network (K8s)
- `infrastructure/k8s/network-policies/cilium-policies.yaml`

## Development Workflow

### Logs
```bash
# All services
docker compose logs -f

# Specific service
docker compose logs -f mcp-server

# With timestamps
docker compose logs -t orchestrator
```

### Rebuilding
```bash
# Rebuild after code changes
docker compose build

# Force rebuild (no cache)
docker compose build --no-cache

# Rebuild specific service
docker compose build mcp-server
```

### Database Access
```bash
# PostgreSQL
docker compose exec postgres psql -U sentinel -d sentinel_audit

# Redis
docker compose exec redis redis-cli -a "${REDIS_PASSWORD}"
```

### Testing OPA Policies
```bash
# Test a policy decision
curl -X POST http://localhost:8181/v1/data/sentinel/allow \
  -H 'Content-Type: application/json' \
  -d '{
    "input": {
      "tool": "nmap",
      "args": {"target": "localhost"},
      "session_history": {"allowed_targets": ["localhost"]},
      "recent_audit_logs": []
    }
  }'
```

## Troubleshooting

### Container won't start
```bash
# Check logs
docker compose logs [service-name]

# Disable security profiles temporarily
# Comment out security_opt in docker-compose.yml

# Check AppArmor
sudo aa-status | grep sentinel-mcp
sudo dmesg | grep apparmor
```

### Health check fails
```bash
# Check service health
docker compose ps

# Manual health check
docker compose exec orchestrator curl localhost:3000/health
```

### Network issues
```bash
# List networks
docker network ls

# Inspect network
docker network inspect sentinel-control

# Check connectivity
docker compose exec orchestrator ping redis
```

## Production Deployment

### Before deploying:

- [ ] Change default passwords in `.env`
- [ ] Generate strong secrets for all services
- [ ] Configure TLS certificates (Let's Encrypt)
- [ ] Set up external monitoring (Prometheus/Grafana)
- [ ] Configure backup for PostgreSQL
- [ ] Review and adjust OPA policies
- [ ] Enable audit logging to external SIEM
- [ ] Set resource limits (CPU/memory)

### K8s Deployment

For Kubernetes deployment:

1. Apply Cilium network policies:
```bash
kubectl apply -f infrastructure/k8s/network-policies/
```

2. Convert Docker Compose to K8s manifests:
```bash
kompose convert -f docker-compose.yml
```

3. Add resource limits in manifests

4. Deploy with Helm (recommended)

## Next Steps

After infrastructure is running:

1. **Implement MCP Server** (Phase 1 Part 2)
   - Go code in `mcp-server/`
   - Tool wrappers (nmap, nuclei)

2. **Implement Orchestrator** (Phase 1 Part 2) 
   - TypeScript code in `orchestrator/`
   - Gemini integration
   - Agent system

3. **Testing**
   - Unit tests
   - Integration tests
   - Security tests

## Support

For issues or questions:
- Check logs: `docker compose logs`
- Review policies: `infrastructure/opa/policies/`
- Consult docs: `docs/`

---

**Status**: Phase 1 Part 1 (Infrastructure) - **COMPLETE** ✅
