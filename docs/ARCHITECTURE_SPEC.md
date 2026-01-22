# Sentinel-MCP: Autonomous Security Agent Architecture Specification

## 1. Foundation & MCP Server Engine (Phase 1 & 2)

### 1.1 Architecture Overview
The system upgrades to a Four-Tier Secure Microservices Architecture:

```mermaid
graph TD
    User[User/CI] --> Orch[Host Orchestrator Layer]
    Orch --> Control[Control Plane]
    Control --> MCP[MCP Server Cluster]
    MCP --> Infra[Infrastructure Layer]

    subgraph "Host Orchestrator Layer"
        Orch_TS[TypeScript + MCP Client SDK]
        LLM[Gemini 1.5 Pro]
    end

    subgraph "Control Plane (gRPC/HTTP2)"
        Redis[Redis State Manager]
        PG[PostgreSQL Audit Log]
        Guard[Guardrail AI]
    end

    subgraph "MCP Server Cluster (Go)"
        Reg[Tool Registry]
        Sandbox[Execution Sandbox]
        Logger[Audit Logger]
    end

    subgraph "Infrastructure Layer"
        Docker[Docker Swarm/K3s]
        Cilium[Cilium Network Policies]
        OPA[OPA Gatekeeper]
    end
```

### 1.2 Core Components

#### Host Orchestrator Layer
- **Stack:** TypeScript, MCP Client SDK, Gemini 1.5 Pro.
- **Role:** High-level planning, delegation, and review.

#### Control Plane
- **Redis:** Persistent agent memory across restarts, state machine.
- **PostgreSQL:** Long-term audit logging.
- **Guardrail AI:** Pre-execution safety checks.

#### MCP Server Cluster (Go)
- **Performance:** Static binary, high concurrency.
- **Isolation:** Each tool runs in a kernel-isolated environment (gVisor/Seccomp).
- **Policy:** OPA/Rego policies prevent dangerous commands before execution.

#### Infrastructure Layer
- **Containerization:** Docker Swarm/K3s.
- **Security:** Cilium for networking, OPA Gatekeeper for admission.

### 1.3 Infrastructure Security Specification

#### Container Security (Seccomp & AppArmor)
- **Seccomp (`ctr-seccomp.json`):** Whitelist approach. Blocks `mount`, `reboot`, `setuid`.
- **AppArmor (`ctr-apparmor.profile`):** Restricts network access, file writes (`/tmp` only), and capabilities.

#### Network Security
- **Segmentation:** Separate networks for Attacker (`sentinel-attack`) and Target (`sentinel-target`).
- **Firewall:** OPA Proxy (`sentinel-firewall`) mediating traffic.

#### Docker Configuration
- **Base Image:** `debian:bookworm-slim` or `distroless` (replacing Kali for production).
- **User:** Non-root `scanner` user (UID 1001).
- **Read-Only:** Root filesystem is read-only.

### 1.4 MCP Server Implementation (Go)

- **Structure:** Clean separation of `cmd`, `pkg` (core, tools, sandbox), and `tools`.
- **Core Server:** Handles tool registry, Redis connection, and auditing.
- **Tool Registry:** Dynamic registration of tools (Nmap, Gobuster, etc.).
- **Sandbox Manager:** Uses `gvisor` (runsc) or `containerd` to execute tools safely.
- **Policy Engine:** Integration with OPA for "Allow/Deny" decisions on tool execution.

---

## 2. Intelligence Layer & Orchestration (Phase 3)

### 2.1 Multi-Agent Cognitive Core

The system utilizes a Multi-Agent architecture orchestrated by a TypeScript engine.

```mermaid
graph TB
    subgraph "Orchestrator"
        Planner[Planner Agent] -->|Strategy| Executor[Executor Agent]
        Executor -->|Observations| Reviewer[Reviewer Agent]
        Reviewer -->|Feedback| Planner
    end
```

#### Planner Agent
- **Role:** Generates strategic plans based on mission objectives.
- **Model:** Gemini 1.5 Pro (Large Context).
- **Output:** Structured Execution Plan (Phased: Recon -> Scan -> Exploit).

#### Executor Agent
- **Role:** Executes the plan using MCP tools.
- **Safety:** Checks Guardrails before every tool call.
- **Resilience:** Implements retry logic and circuit breakers.

#### Reviewer Agent
- **Role:** Analyzes tool output, identifies vulnerabilities, and assesses risk.
- **Model:** Gemini 1.5 Pro (or Claude Opus if available).
- **Output:** Structured Findings (CVSS), Risk Score, Next Steps.

### 2.2 State Management
- **Redis:** Hot state (Session ID, current phase, recent logs).
- **PostgreSQL:** Cold state (Historical missions, structured findings).

### 2.3 Monitoring
- **Real-time:** WebSocket server pushing events to a React Dashboard.
- **Metrics:** Prometheus/Grafana for system health.

---

## 3. Advanced Tooling & Reporting (Phase 4 & 5)

### 3.1 Advanced Tooling Suite
- **Nuclei:** Integrated for template-based vulnerability scanning (CVEs).
- **Metasploit:** Integrated via REST API (safer than RPC) for validated exploitation.
- **Custom Exploits:** WASM-based, signed modules for specific targets.

### 3.2 Threat Intelligence Fabric
- **Enrichment:** Shodan/Censys for external exposure data.
- **Vulnerability Data:** NIST NVD API for CVSS scores, EPSS for probability.
- **Correlation:** Maps findings to known threat actors or campaigns.

### 3.3 Autonomous Reporting
- **Format:** LaTeX-generated PDF reports.
- **Content:** Executive summary, risk matrix, detailed technical findings, remediation steps.
- **Delivery:** Automated via n8n workflows (Slack, Email).

### 3.4 ML-Based False Positive Reduction
- **Validator:** Ensemble approach using Rule-based + ML (Fine-tuned DeBERTa) + Heuristics.
- **Goal:** Reduce alert fatigue by filtering non-exploitable findings.

---

## 4. Implementation Priorities

### Critical (Immediate)
1. **Fix Dockerfile:** Move to secure base image.
2. **Sandbox:** Implement proper gVisor/containerd isolation.
3. **Guardrails:** Add pre-LLM validation logic.
4. **Policy:** Enhance OPA integration.

### High (Next)
1. **LLM Safety:** Configure strict safety settings.
2. **Retry Logic:** Implement robust error handling.
3. **Observability:** Add tracing (Jaeger).

### Medium (Later)
1. **Advanced Tools:** Metasploit REST integration.
2. **ML Validation:** Train/deploy FP reduction model.
3. **Distributed:** Scaling to multiple workers.
