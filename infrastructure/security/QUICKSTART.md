# Quick Start: Implementing Container Security Profiles

## ⚠️ IMPORTANT: Run Everything on Your Host Linux Machine

**These profiles are installed on your HOST Linux system (where Docker runs), NOT inside containers!**

- AppArmor profile → Installed on your **host Linux machine**
- Seccomp profile → Used by Docker (reads file from **host filesystem**)
- All commands below → Run on your **host Linux machine**

## 🚀 Quick Implementation (5 minutes)

### ⚠️ Docker Requirements

**Installation**: ✅ No Docker needed - Profiles install on your host Linux system
**Usage**: ✅ Docker required - Profiles protect Docker containers
**Testing**: ⚠️ Docker optional - Tests verify profiles work (can skip if Docker not available)

### Step 1: Install Prerequisites (On Your Host Linux Machine)

```bash
# Ubuntu/Debian - Install on HOST
sudo apt-get update
sudo apt-get install -y apparmor apparmor-utils jq

# RHEL/CentOS - Install on HOST
sudo yum install -y apparmor-utils jq

# Verify AppArmor is running on HOST
sudo systemctl status apparmor
```

### Step 2: Apply Profiles (On Your Host Linux Machine)

```bash
# Run on your HOST Linux machine (Docker NOT required for installation)
cd infrastructure/security
sudo ./apply-profiles.sh

# This script will:
# - Install AppArmor profile on your HOST system ✅
# - Validate seccomp JSON file ✅
# - Test with Docker (if available) ⚠️
# - Skip Docker tests if Docker not running (that's OK!)
```

**Note**: If Docker is not installed or not running, the script will:
- ✅ Still install AppArmor profile (this is the important part!)
- ✅ Still validate seccomp JSON file
- ⚠️ Skip Docker tests (profiles are still valid and ready to use)

### Step 3: Test Profiles

```bash
./test-profiles.sh
```

### Step 4: Use in Docker Compose

Update your `docker-compose.production.yml`:

```yaml
services:
  sentinel-attacker:
    # ... other config ...
    security_opt:
      - apparmor=sentinel-mcp
      - seccomp=${PWD}/infrastructure/security/ctr-seccomp.json
```

**Important**: Use absolute path or `${PWD}` for seccomp in docker-compose.

## 📋 What Each Profile Does

### Seccomp (`ctr-seccomp.json`)
- **Blocks dangerous syscalls**: mount, umount, reboot, setuid, setgid
- **Allows necessary syscalls**: network operations, file I/O
- **Kernel-level protection**: Cannot be bypassed by user code

### AppArmor (`ctr-apparmor.profile`)
- **Restricts file access**: Only allows specific binaries and directories
- **Network controls**: Allows TCP/UDP/ICMP, blocks raw sockets (except with capability)
- **Capability management**: Grants only NET_RAW, NET_ADMIN
- **Application-level protection**: Complements seccomp

## 🔍 Verify Profiles Are Active

```bash
# Start container
docker-compose up -d sentinel-attacker

# Check AppArmor
docker exec sentinel-attacker cat /proc/self/attr/current
# Should show: sentinel-mcp (enforce)

# Check Seccomp
docker exec sentinel-attacker cat /proc/self/status | grep Seccomp
# Should show: Seccomp: 2
```

## 🐛 Troubleshooting

### Profile Not Loading
```bash
# Check AppArmor status
sudo aa-status

# Reload profile
sudo apparmor_parser -r /etc/apparmor.d/sentinel-mcp
```

### Container Won't Start
```bash
# Check Docker logs
docker logs sentinel-attacker

# Check AppArmor logs
sudo dmesg | grep apparmor | tail -20
```

### Test Without Profiles (Debug)
```yaml
# Temporarily comment out in docker-compose.yml
# security_opt:
#   - apparmor=sentinel-mcp
#   - seccomp=./infrastructure/security/ctr-seccomp.json
```

## 📚 Files Created

- ✅ `ctr-seccomp.json` - Seccomp profile
- ✅ `ctr-apparmor.profile` - AppArmor profile  
- ✅ `apply-profiles.sh` - Installation script
- ✅ `test-profiles.sh` - Testing script
- ✅ `README.md` - Detailed documentation

## ✅ Next Steps

1. Apply profiles: `sudo ./apply-profiles.sh`
2. Test profiles: `./test-profiles.sh`
3. Update docker-compose.yml with security_opt
4. Start containers: `docker-compose up -d`
5. Verify profiles are active in running containers

Done! Your containers are now hardened. 🎉

