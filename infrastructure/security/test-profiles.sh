#!/bin/bash
# Script to test security profiles

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROFILE_NAME="sentinel-mcp"

echo "🧪 Testing Sentinel-MCP Security Profiles"
echo ""

# Test 1: Seccomp blocks mount syscall
echo "Test 1: Seccomp should block mount syscall"
if docker run --rm --security-opt seccomp="$SCRIPT_DIR/ctr-seccomp.json" alpine:latest sh -c "mount -t tmpfs tmpfs /mnt" 2>&1 | grep -q "Operation not permitted"; then
    echo "✅ PASS: mount syscall correctly blocked"
else
    echo "❌ FAIL: mount syscall was not blocked"
fi
echo ""

# Test 2: Seccomp allows normal operations
echo "Test 2: Seccomp should allow normal operations"
if docker run --rm --security-opt seccomp="$SCRIPT_DIR/ctr-seccomp.json" alpine:latest sh -c "echo 'test' && ls /" > /dev/null 2>&1; then
    echo "✅ PASS: Normal operations work"
else
    echo "❌ FAIL: Normal operations blocked"
fi
echo ""

# Test 3: AppArmor profile is loaded
echo "Test 3: AppArmor profile should be loaded"
if sudo aa-status | grep -q "$PROFILE_NAME"; then
    echo "✅ PASS: AppArmor profile is loaded"
    sudo aa-status | grep "$PROFILE_NAME"
else
    echo "❌ FAIL: AppArmor profile not loaded"
    echo "   Run: sudo ./apply-profiles.sh"
fi
echo ""

# Test 4: AppArmor works with Docker
echo "Test 4: AppArmor should work with Docker"
if docker run --rm --security-opt apparmor="$PROFILE_NAME" alpine:latest sh -c "echo 'test'" > /dev/null 2>&1; then
    echo "✅ PASS: AppArmor works with Docker"
else
    echo "❌ FAIL: AppArmor Docker test failed"
fi
echo ""

# Test 5: Check profile in running container
echo "Test 5: Verify profile in running container"
CONTAINER_ID=$(docker run -d --rm --security-opt apparmor="$PROFILE_NAME" --security-opt seccomp="$SCRIPT_DIR/ctr-seccomp.json" alpine:latest sleep 10)
sleep 1

APPARMOR_STATUS=$(docker exec "$CONTAINER_ID" cat /proc/self/attr/current 2>/dev/null || echo "not_found")
SECCOMP_STATUS=$(docker exec "$CONTAINER_ID" cat /proc/self/status 2>/dev/null | grep Seccomp || echo "not_found")

if echo "$APPARMOR_STATUS" | grep -q "$PROFILE_NAME"; then
    echo "✅ PASS: AppArmor profile active in container: $APPARMOR_STATUS"
else
    echo "⚠️  WARN: AppArmor status: $APPARMOR_STATUS"
fi

if echo "$SECCOMP_STATUS" | grep -q "2"; then
    echo "✅ PASS: Seccomp active in container (mode 2)"
else
    echo "⚠️  WARN: Seccomp status: $SECCOMP_STATUS"
fi

docker stop "$CONTAINER_ID" > /dev/null 2>&1
echo ""

echo "✅ Testing complete!"

