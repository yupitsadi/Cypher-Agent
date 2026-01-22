# Next Steps After Profile Installation

## ✅ Current Status

Your security profiles are successfully installed:
- ✅ Seccomp profile: Valid JSON (ready to use)
- ✅ AppArmor profile: Loaded on host system (`sentinel-mcp`)
- ⚠️ Docker: Not installed/running (needed for usage)

## 🚀 Next Steps

### Step 1: Install Docker (If Not Already Installed)

```bash
# Check if Docker is installed
docker --version

# If not installed, install Docker (Ubuntu/Debian)
sudo apt-get update
sudo apt-get install -y docker.io docker-compose

# Start Docker service
sudo systemctl start docker
sudo systemctl enable docker

# Add your user to docker group (optional, to run without sudo)
sudo usermod -aG docker $USER
# Log out and back in for group change to take effect

# Verify Docker is working
docker run hello-world
```

### Step 2: Test the Profiles with Docker

```bash
cd infrastructure/security

# Run diagnostic script to verify everything works
./diagnose-seccomp.sh

# Or run the test script
./test-profiles.sh
```

### Step 3: Update Docker Compose Configuration

You need to add the security profiles to your `docker-compose.production.yml`:

```yaml
services:
  sentinel-attacker:
    # ... existing config ...
    
    # Add security profiles here:
    security_opt:
      - apparmor=sentinel-mcp  # Profile name (loaded on host)
      - seccomp=${PWD}/infrastructure/security/ctr-seccomp.json  # File path
    
    # ... rest of config ...
```

**Important Notes:**
- Use `${PWD}` for seccomp path (works from any directory)
- Or use absolute path: `/home/aditya/Security-agent/infrastructure/security/ctr-seccomp.json`
- AppArmor uses profile **name** (`sentinel-mcp`), not file path

### Step 4: Create/Update Docker Compose File

If you don't have a docker-compose file yet, create one:

```bash
# Navigate to project root
cd /home/aditya/Security-agent

# Create docker-compose.yml (or update existing one)
# See: infrastructure/security/docker-compose-example.yml
```

### Step 5: Start Containers with Security Profiles

```bash
# From project root
docker-compose -f infrastructure/docker-compose.production.yml up -d

# Or if using standard docker-compose.yml
docker-compose up -d
```

### Step 6: Verify Profiles Are Active

```bash
# Check AppArmor profile in container
docker exec sentinel-attacker cat /proc/self/attr/current
# Should show: sentinel-mcp (enforce)

# Check seccomp is active
docker exec sentinel-attacker cat /proc/self/status | grep Seccomp
# Should show: Seccomp: 2 (mode 2 = filter active)

# Check that blocked syscalls are denied
docker exec sentinel-attacker sh -c "mount -t tmpfs tmpfs /mnt"
# Should fail with: "mount: /mnt: Operation not permitted"
```

## 📋 Checklist

- [ ] Docker installed and running
- [ ] Docker daemon started: `sudo systemctl start docker`
- [ ] Profiles tested: `./diagnose-seccomp.sh`
- [ ] Docker compose file updated with `security_opt`
- [ ] Containers started: `docker-compose up -d`
- [ ] Profiles verified in running container

## 🔍 Troubleshooting

### Docker Not Found
```bash
# Install Docker
sudo apt-get install docker.io

# Start Docker
sudo systemctl start docker

# Verify
docker --version
```

### Profile Not Applied in Container
```bash
# Check AppArmor profile is loaded on host
sudo aa-status | grep sentinel-mcp

# Reload if needed
sudo apparmor_parser -r /etc/apparmor.d/sentinel-mcp

# Restart container
docker-compose restart sentinel-attacker
```

### Seccomp Path Issues
```bash
# Use absolute path in docker-compose.yml
security_opt:
  - seccomp=/home/aditya/Security-agent/infrastructure/security/ctr-seccomp.json

# Or verify path exists
ls -la infrastructure/security/ctr-seccomp.json
```

## 🎯 Quick Start Commands

```bash
# 1. Install Docker (if needed)
sudo apt-get install docker.io && sudo systemctl start docker

# 2. Test profiles
cd infrastructure/security && ./diagnose-seccomp.sh

# 3. Update docker-compose.yml with security_opt

# 4. Start containers
cd /home/aditya/Security-agent
docker-compose up -d

# 5. Verify
docker exec sentinel-attacker cat /proc/self/attr/current
```

## 📚 Reference Files

- `docker-compose-example.yml` - Example configuration
- `README.md` - Full documentation
- `QUICKSTART.md` - Quick reference
- `DOCKER-REQUIREMENTS.md` - Docker requirements explained

## ✅ You're Ready!

Your security profiles are installed and ready. The next step is to:
1. Install Docker (if needed)
2. Update your docker-compose.yml
3. Start using the profiles!

Good luck! 🚀

