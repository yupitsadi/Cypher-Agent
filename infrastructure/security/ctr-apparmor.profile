#include <tunables/global>

profile sentinel-mcp flags=(attach_disconnected,mediate_deleted) {
  #include <abstractions/base>
  
  # Network access
  network inet tcp,
  network inet udp,
  network inet icmp,
  
  # Capabilities
  capability net_raw,
  capability net_admin,
  capability setuid,
  capability setgid,
  capability dac_override,
  
  # Deny dangerous operations
  deny mount,
  deny remount,
  deny umount,
  deny pivot_root,
  deny /sys/** w,
  deny /proc/sys/** w,
  deny /proc/sysrq-trigger rw,
  deny /proc/kcore r,
  deny /proc/kallsyms r,
  deny /proc/kmsg r,
  
  # Allow specific binaries
  /usr/bin/nmap ix,
  /usr/bin/curl ix,
  /usr/bin/python3 ix,
  /usr/bin/python3.* ix,
  
  # Allow MCP server binary and tools
  /opt/mcp-server/bin/** ix,
  /opt/mcp-server/tools/** ix,
  /opt/mcp-server/configs/** r,
  
  # Allow temporary directories
  /tmp/** rw,
  /var/tmp/** rw,
  
  # Allow logs directory
  /opt/mcp-server/logs/** rw,
  
  # Deny access to sensitive files
  deny /etc/shadow r,
  deny /etc/passwd w,
  deny /root/** rw,
  deny /home/** rw,
  
  # Allow reading system libraries
  /lib/** rm,
  /lib64/** rm,
  /usr/lib/** rm,
  /usr/lib64/** rm,
}

