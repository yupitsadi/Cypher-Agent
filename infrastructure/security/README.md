# Container Security Profiles Implementation Guide

This directory contains security profiles for hardening the Sentinel-MCP containers.

## ⚠️ IMPORTANT: Where Profiles Run

**These profiles run on your HOST Linux machine, NOT inside Docker containers:**

- **AppArmor Profile**: Must be installed on your **host Linux system** (the machine running Docker)
  - Docker uses your host's AppArmor system to enforce the profile
  - The profile is loaded into the host's AppArmor system
  - Containers inherit the profile from the host

- **Seccomp Profile**: Applied by Docker using your **host kernel's seccomp support**
  - Docker reads the JSON file and applies it via the host kernel
  - No "installation" needed - Docker handles it automatically
  - The profile file just needs to be accessible to Docker

**Summary**: 
- ✅ Run `apply-profiles.sh` on your **host Linux machine** (where Docker is installed)
- ✅ AppArmor profile gets loaded into your **host's AppArmor system**
- ✅ Seccomp profile is used by Docker (no host installation needed)
- ❌ Do NOT try to install these inside Docker containers

## Files

- `ctr-seccomp.json` - Seccomp profile (syscall filtering) - Used by Docker
- `ctr-apparmor.profile` - AppArmor profile (access control) - Installed on host

### 1. Check AppArmor Support (On Your Host Linux Machine)

```bash
# Check if AppArmor is enabled on your HOST system
sudo aa-status

# If not installed (Ubuntu/Debian) - Install on HOST
sudo apt-get install apparmor apparmor-utils

# If not installed (RHEL/CentOS) - Install on HOST
sudo yum install apparmor-utils

# Verify AppArmor is running
systemctl status apparmor
```

### 2. Check Docker Seccomp Support (On Your Host)

```bash
# Docker uses your host kernel's seccomp support
# Check if Docker supports seccomp (should be enabled by default)
docker info | grep seccomp

# Verify your kernel supports seccomp
grep CONFIG_SECCOMP /boot/config-$(uname -r)
# Should show: CONFIG_SECCOMP=y
```

## Implementation Steps

### Step 1: Load AppArmor Profile (On Your Host Linux Machine)

```bash
# IMPORTANT: Run these commands on your HOST Linux machine (where Docker is installed)
# NOT inside a Docker container!

# Copy profile to AppArmor directory on HOST
sudo cp infrastructure/security/ctr-apparmor.profile /etc/apparmor.d/sentinel-mcp

# Load the profile into HOST's AppArmor system
sudo apparmor_parser -r /etc/apparmor.d/sentinel-mcp

# Verify it's loaded on HOST
sudo aa-status | grep sentinel-mcp
# Should show: sentinel-mcp (enforce)
```

### Step 2: Test the Profiles

#### Test Seccomp Profile

```bash
# Test with a simple container
docker run --rm \
  --security-opt seccomp=./infrastructure/security/ctr-seccomp.json \
  alpine:latest \
  sh -c "echo 'Seccomp test successful'"

# Test that blocked syscalls are denied
docker run --rm \
  --security-opt seccomp=./infrastructure/security/ctr-seccomp.json \
  alpine:latest \
  sh -c "mount -t tmpfs tmpfs /mnt"  # Should fail with "Operation not permitted"
```

#### Test AppArmor Profile

```bash
# Test with AppArmor profile
docker run --rm \
  --security-opt apparmor=sentinel-mcp \
  alpine:latest \
  sh -c "echo 'AppArmor test successful'"

# Check AppArmor logs
sudo dmesg | grep apparmor
```

### Step 3: Use in Docker Compose

The profiles are automatically used in `docker-compose.production.yml`:

```yaml
security_opt:
  - apparmor=sentinel-mcp  # References profile loaded on HOST
  - seccomp=./infrastructure/security/ctr-seccomp.json  # File path on HOST
```

**Important Notes**:
- **AppArmor**: Uses profile **name** (`sentinel-mcp`) - must be loaded on HOST first
- **Seccomp**: Uses **file path** - file must be accessible on HOST filesystem
- For Docker Compose, use absolute paths or paths relative to the compose file location
- Both profiles are enforced by Docker using your HOST's kernel/AppArmor system

### Step 4: Verify in Running Container

```bash
# Start the container
docker-compose -f infrastructure/docker-compose.production.yml up -d sentinel-attacker

# Check AppArmor profile is applied
docker exec sentinel-attacker cat /proc/self/attr/current
# Should show: sentinel-mcp (enforce)

# Check seccomp is applied
docker exec sentinel-attacker cat /proc/self/status | grep Seccomp
# Should show: Seccomp: 2 (SECCOMP_MODE_FILTER)
```

## Troubleshooting

### AppArmor Profile Not Loading

```bash
# Check for syntax errors
sudo apparmor_parser -r /etc/apparmor.d/sentinel-mcp

# View detailed errors
sudo apparmor_parser -d /etc/apparmor.d/sentinel-mcp

# Check AppArmor status
sudo aa-status
```

### Seccomp Profile Not Working

```bash
# Validate JSON syntax
cat infrastructure/security/ctr-seccomp.json | jq .

# Test with Docker directly
docker run --rm --security-opt seccomp=./infrastructure/security/ctr-seccomp.json alpine:latest sh
```

### Container Fails to Start

If the container fails to start after applying profiles:

1. **Check AppArmor logs**: `sudo dmesg | grep apparmor`
2. **Check Docker logs**: `docker logs sentinel-attacker`
3. **Temporarily disable profiles** to test:
   ```yaml
   # Comment out security_opt in docker-compose.yml
   # security_opt:
   #   - apparmor=sentinel-mcp
   #   - seccomp=./infrastructure/security/ctr-seccomp.json
   ```
4. **Gradually re-enable** and test each profile separately

## Customization

### Adding More Blocked Syscalls

Edit `ctr-seccomp.json`:
```json
{
  "names": ["new_syscall_to_block"],
  "action": "SCMP_ACT_ERRNO",
  "errnoRet": 1
}
```

### Adding More File Permissions

Edit `ctr-apparmor.profile`:
```
# Allow access to new directory
/opt/new-tool/** rw,
```

After changes:
```bash
sudo apparmor_parser -r /etc/apparmor.d/sentinel-mcp
```

## Security Notes

1. **Seccomp** blocks dangerous syscalls at the kernel level
2. **AppArmor** restricts file and network access
3. Both work together for defense-in-depth
4. Test thoroughly before production deployment
5. Monitor logs for denied operations (may indicate legitimate needs)

## References

- [Docker Security Documentation](https://docs.docker.com/engine/security/)
- [Seccomp Documentation](https://docs.docker.com/engine/security/seccomp/)
- [AppArmor Documentation](https://apparmor.net/)

