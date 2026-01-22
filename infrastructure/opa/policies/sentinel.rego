# Sentinel-MCP OPA Policy
# Controls tool execution and enforces security guardrails

package sentinel

import future.keywords.if
import future.keywords.in
import strings

# ============================================================================
# Main Policy Decision
# ============================================================================

# Allow tool execution if all checks pass
allow if {
    not deny_rules[_]
}

# Collect all denial reasons
deny_rules[reason] if reason := blocked_syscalls
deny_rules[reason] if reason := rate_limit_exceeded
deny_rules[reason] if reason := unauthorized_target
deny_rules[reason] if reason := dangerous_tool_combination

# ============================================================================
# Blocked Syscalls Check
# ============================================================================

blocked_syscalls := "Blocked: Dangerous syscall detected" if {
    input.tool == "custom_exploit"
    requires_dangerous_syscall(input.args)
}

requires_dangerous_syscall(args) if {
    dangerous_syscalls := ["mount", "reboot", "setuid", "ptrace"]
    some syscall in dangerous_syscalls
    contains(strings.lower(json.marshal(args)), syscall)
}

# ============================================================================
# Rate Limiting
# ============================================================================

rate_limit_exceeded := "Blocked: Rate limit exceeded" if {
    count(input.recent_audit_logs) > max_requests_per_minute
}

max_requests_per_minute := 10

# ============================================================================
# Target Authorization
# ============================================================================

unauthorized_target := "Blocked: Target not in whitelist" if {
    input.args.target
    not is_target_allowed(input.args.target)
}

is_target_allowed(target) if {
    # Check against session whitelist
    some allowed_target in input.session_history.allowed_targets
    target == allowed_target
}

is_target_allowed(target) if {
    # Allow localhost and private IPs for testing
    private_ranges := ["127.0.0.1", "localhost", "10.", "172.", "192.168."]
    some prefix in private_ranges
    startswith(target, prefix)
}

# ============================================================================
# Dangerous Tool Combinations
# ============================================================================

dangerous_tool_combination := "Blocked: Exploitation without prior reconnaissance" if {
    input.tool in exploitation_tools
    not has_reconnaissance_phase
}

exploitation_tools := ["metasploit", "custom_exploit", "sqlmap"]

has_reconnaissance_phase if {
    some log in input.recent_audit_logs
    log.tool in ["nmap", "nuclei", "gobuster"]
}

# ============================================================================
# Tool-Specific Rules
# ============================================================================

# Nmap restrictions
deny_rules["Blocked: Nmap aggressive scan not allowed"] if {
    input.tool == "nmap"
    contains(input.args.flags, "-A")
    not input.session_history.aggressive_scan_approved
}

# Metasploit restrictions
deny_rules["Blocked: Metasploit requires explicit approval"] if {
    input.tool == "metasploit"
    not input.session_history.metasploit_approved
}

# SQL injection restrictions
deny_rules["Blocked: SQLMap requires vulnerability confirmation"] if {
    input.tool == "sqlmap"
    not input.session_history.sql_vulnerability_confirmed
}

# ============================================================================
# Time-Based Restrictions
# ============================================================================

deny_rules["Blocked: Outside allowed time window"] if {
    not is_within_allowed_time
}

is_within_allowed_time if {
    # Allow 24/7 if no time restrictions set
    not input.session_history.time_restrictions
}

is_within_allowed_time if {
    # Check if current time is within allowed window
    input.session_history.time_restrictions
    current_hour := time.now_ns() / 3600000000000
    current_hour >= input.session_history.time_restrictions.start_hour
    current_hour <= input.session_history.time_restrictions.end_hour
}

# ============================================================================
# Helper Functions
# ============================================================================

contains(str, substr) if {
    indexof(str, substr) != -1
}
