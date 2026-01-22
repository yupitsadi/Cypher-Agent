# Fix Docker Compose Configuration

## ⚠️ Important: Your docker-compose.yml Needs Correction

Looking at your plan file (`part-1.txt` lines 101-103), there's an issue with the `security_opt` configuration:

### ❌ Current (Incorrect):
```yaml
security_opt:
  - apparmor=infrastructure/security/ctr-apparmor.profile  # WRONG!
  - seccomp=infrastructure/security/ctr-seccomp.json
```

### ✅ Correct:
```yaml
security_opt:
  - apparmor=sentinel-mcp  # Profile NAME, not file path!
  - seccomp=${PWD}/infrastructure/security/ctr-seccomp.json  # Use ${PWD} or absolute path
```

## Why This Matters

1. **AppArmor**: Must use the **profile name** (`sentinel-mcp`), not the file path
   - The profile is already loaded on your host system
   - Docker references it by name

2. **Seccomp**: Must use **file path** (relative or absolute)
   - Use `${PWD}` for portability
   - Or use absolute path: `/home/aditya/Security-agent/infrastructure/security/ctr-seccomp.json`

## Corrected Docker Compose Section

```yaml
services:
  sentinel-attacker:
    build:
      context: ../
      dockerfile: infrastructure/dockerfiles/Dockerfile.attacker
      args:
        GO_VERSION: 1.21
        MCPA_VERSION: v0.1.0
    container_name: sentinel-attacker
    networks:
      sentinel-attack:
        ipv4_address: 172.20.0.10
    
    # ==================== SECURITY PROFILES (CORRECTED) ====================
    security_opt:
      - apparmor=sentinel-mcp  # ✅ Profile name (loaded on host)
      - seccomp=${PWD}/infrastructure/security/ctr-seccomp.json  # ✅ File path
    # ======================================================================
    
    cap_drop:
      - ALL
    cap_add:
      - NET_RAW
      - NET_ADMIN
    read_only: true
    tmpfs:
      - /tmp:noexec,nosuid,size=100m
      - /var/tmp:noexec,nosuid,size=100m
    # ... rest of config ...
```

## Quick Fix

When you create your `docker-compose.production.yml`, make sure to use:

```yaml
security_opt:
  - apparmor=sentinel-mcp
  - seccomp=${PWD}/infrastructure/security/ctr-seccomp.json
```

## Alternative: Absolute Path

If `${PWD}` doesn't work, use absolute path:

```yaml
security_opt:
  - apparmor=sentinel-mcp
  - seccomp=/home/aditya/Security-agent/infrastructure/security/ctr-seccomp.json
```

## Verify After Fix

```bash
# Start container
docker-compose up -d sentinel-attacker

# Check AppArmor (should show: sentinel-mcp)
docker exec sentinel-attacker cat /proc/self/attr/current

# Check seccomp (should show: Seccomp: 2)
docker exec sentinel-attacker cat /proc/self/status | grep Seccomp
```

