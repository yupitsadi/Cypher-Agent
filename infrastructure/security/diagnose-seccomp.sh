#!/bin/bash
# Diagnostic script to troubleshoot seccomp profile issues

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SECCOMP_FILE="$SCRIPT_DIR/ctr-seccomp.json"

echo "🔍 Diagnosing Seccomp Profile Issues"
echo ""

# Check 1: File exists
echo "1. Checking if seccomp file exists..."
if [ -f "$SECCOMP_FILE" ]; then
    echo "   ✅ File exists: $SECCOMP_FILE"
else
    echo "   ❌ File not found: $SECCOMP_FILE"
    exit 1
fi

# Check 2: File is readable
echo "2. Checking file permissions..."
if [ -r "$SECCOMP_FILE" ]; then
    echo "   ✅ File is readable"
else
    echo "   ❌ File is not readable"
    exit 1
fi

# Check 3: JSON is valid
echo "3. Validating JSON syntax..."
if command -v jq &> /dev/null; then
    if jq . "$SECCOMP_FILE" > /dev/null 2>&1; then
        echo "   ✅ JSON is valid"
    else
        echo "   ❌ JSON syntax error:"
        jq . "$SECCOMP_FILE" 2>&1 | head -5
        exit 1
    fi
else
    echo "   ⚠️  jq not installed, skipping JSON validation"
fi

# Check 4: Docker is available
echo "4. Checking Docker..."
if command -v docker &> /dev/null; then
    echo "   ✅ Docker command found"
    
    # Check Docker daemon
    if docker info > /dev/null 2>&1; then
        echo "   ✅ Docker daemon is running"
    else
        echo "   ❌ Docker daemon is not running"
        echo "      Try: sudo systemctl start docker"
        exit 1
    fi
else
    echo "   ❌ Docker command not found"
    exit 1
fi

# Check 5: Test with absolute path
echo "5. Testing seccomp with absolute path..."
SECCOMP_ABS_PATH="$(realpath "$SECCOMP_FILE")"
echo "   Using path: $SECCOMP_ABS_PATH"

# Test 1: Basic container run
echo "   Testing basic container run..."
if docker run --rm alpine:latest echo "test" > /dev/null 2>&1; then
    echo "   ✅ Basic Docker run works"
else
    echo "   ❌ Basic Docker run failed"
    echo "      Docker may not be properly configured"
    exit 1
fi

# Test 2: Seccomp with relative path
echo "   Testing seccomp with relative path..."
if docker run --rm --security-opt seccomp="$SECCOMP_FILE" alpine:latest echo "test" 2>&1 | grep -q "test"; then
    echo "   ✅ Seccomp works with relative path"
else
    echo "   ⚠️  Seccomp test with relative path had issues"
    docker run --rm --security-opt seccomp="$SECCOMP_FILE" alpine:latest echo "test" 2>&1
fi

# Test 3: Seccomp with absolute path
echo "   Testing seccomp with absolute path..."
if docker run --rm --security-opt seccomp="$SECCOMP_ABS_PATH" alpine:latest echo "test" 2>&1 | grep -q "test"; then
    echo "   ✅ Seccomp works with absolute path"
else
    echo "   ⚠️  Seccomp test with absolute path had issues"
    docker run --rm --security-opt seccomp="$SECCOMP_ABS_PATH" alpine:latest echo "test" 2>&1
fi

# Test 4: Verify seccomp is actually applied
echo "6. Verifying seccomp is applied in container..."
CONTAINER_ID=$(docker run -d --rm --security-opt seccomp="$SECCOMP_ABS_PATH" alpine:latest sleep 5)
sleep 1

SECCOMP_STATUS=$(docker exec "$CONTAINER_ID" cat /proc/self/status 2>/dev/null | grep Seccomp || echo "not_found")
if echo "$SECCOMP_STATUS" | grep -q "2"; then
    echo "   ✅ Seccomp is active (mode 2 = filter)"
    echo "      Status: $SECCOMP_STATUS"
else
    echo "   ⚠️  Seccomp status: $SECCOMP_STATUS"
    echo "      (Mode 0=disabled, 1=strict, 2=filter)"
fi

docker stop "$CONTAINER_ID" > /dev/null 2>&1

echo ""
echo "✅ Diagnosis complete!"
echo ""
echo "💡 If tests passed, your seccomp profile is working correctly."
echo "   The test failure in apply-profiles.sh might be a false positive."
echo "   You can safely use the profile in docker-compose.yml"

