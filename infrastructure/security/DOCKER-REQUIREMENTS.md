# Docker Requirements for Security Profiles

## Quick Answer

**You need Docker to USE the profiles, but NOT to INSTALL them.**

## Detailed Breakdown

### Installation (No Docker Required)

#### AppArmor Profile Installation
- ✅ **No Docker needed** - Installed on your host Linux system
- ✅ Works with just: `sudo ./apply-profiles.sh`
- ✅ Profile goes to: `/etc/apparmor.d/sentinel-mcp` (on host)

#### Seccomp Profile
- ✅ **No Docker needed** - Just a JSON file
- ✅ No installation required - Docker reads it when needed
- ✅ File location: `infrastructure/security/ctr-seccomp.json`

### Testing (Docker Optional)

The test scripts (`apply-profiles.sh`, `test-profiles.sh`) try to test with Docker:
- ⚠️ **Docker needed for tests** - But tests are optional
- ✅ **Profiles work without tests** - Tests just verify they work
- ✅ If Docker isn't running, tests are skipped (profiles still valid)

### Usage (Docker Required)

To actually USE the profiles with containers:
- ✅ **Docker required** - Profiles protect Docker containers
- ✅ Docker reads seccomp JSON when starting containers
- ✅ Docker uses host's AppArmor to enforce AppArmor profile

## What You Can Do Without Docker

### 1. Install AppArmor Profile (No Docker)
```bash
cd infrastructure/security
sudo ./apply-profiles.sh
# This will:
# - Install AppArmor profile on host ✅
# - Skip Docker tests if Docker not available ⚠️
# - Profiles are still valid and ready ✅
```

### 2. Validate Profiles (No Docker)
```bash
# Validate JSON syntax
jq . infrastructure/security/ctr-seccomp.json

# Validate AppArmor syntax
sudo apparmor_parser -d infrastructure/security/ctr-apparmor.profile

# Check AppArmor is loaded
sudo aa-status | grep sentinel-mcp
```

## What Requires Docker

### 1. Testing Profiles
```bash
# These tests need Docker running
./test-profiles.sh
./diagnose-seccomp.sh
```

### 2. Using Profiles with Containers
```bash
# Docker must be running to use profiles
docker-compose up -d
# or
docker run --security-opt apparmor=sentinel-mcp ...
```

## Installation Without Docker

If you don't have Docker yet, you can still install the profiles:

```bash
# Step 1: Install AppArmor (if not installed)
sudo apt-get install apparmor apparmor-utils

# Step 2: Install AppArmor profile (no Docker needed)
cd infrastructure/security
sudo cp ctr-apparmor.profile /etc/apparmor.d/sentinel-mcp
sudo apparmor_parser -r /etc/apparmor.d/sentinel-mcp

# Step 3: Verify (no Docker needed)
sudo aa-status | grep sentinel-mcp
# Should show: sentinel-mcp (enforce)

# Step 4: Seccomp file is ready (no installation needed)
# Just keep: infrastructure/security/ctr-seccomp.json
```

## Summary Table

| Action | Docker Required? | Notes |
|--------|----------------|-------|
| Install AppArmor profile | ❌ No | Installs on host system |
| Install seccomp profile | ❌ No | Just a JSON file, no install |
| Validate profiles | ❌ No | Can validate syntax without Docker |
| Test profiles | ✅ Yes | Tests need Docker to run containers |
| Use profiles | ✅ Yes | Profiles protect Docker containers |

## When to Install Docker

Install Docker when you're ready to:
1. ✅ Run containers that need security profiles
2. ✅ Test the profiles work correctly
3. ✅ Use docker-compose with security profiles

## Current Status

If you've run `sudo ./apply-profiles.sh`:
- ✅ AppArmor profile is installed on your host
- ✅ Seccomp JSON file is ready
- ⚠️ Docker tests may have been skipped (that's OK!)
- ✅ Profiles are ready to use when you start Docker

## Next Steps

1. **If Docker is not installed yet:**
   ```bash
   # Install Docker (Ubuntu/Debian)
   sudo apt-get update
   sudo apt-get install docker.io docker-compose
   sudo systemctl start docker
   sudo systemctl enable docker
   ```

2. **If Docker is installed but not running:**
   ```bash
   sudo systemctl start docker
   ```

3. **Then test the profiles:**
   ```bash
   cd infrastructure/security
   ./diagnose-seccomp.sh
   ```

4. **Or just use them in docker-compose:**
   ```yaml
   security_opt:
     - apparmor=sentinel-mcp
     - seccomp=${PWD}/infrastructure/security/ctr-seccomp.json
   ```

## Bottom Line

- **Installation**: ✅ No Docker needed
- **Usage**: ✅ Docker required (profiles protect containers)
- **Tests**: ⚠️ Docker optional (just for verification)

Your profiles are installed and ready. Install Docker when you're ready to use them! 🚀

