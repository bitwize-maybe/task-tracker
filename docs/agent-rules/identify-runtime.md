---
name: identify-runtime
description: Identify this agent's container, homelab instance, workspace purpose, specialist role and authority boundaries. Use at session startup and after changing workspace or execution context.
compatibility: Requires local read access and registered OpenViking tools when available; host identity may remain unknown.
metadata:
  owner: homelab
  version: "1.0"
  scope: local-instance
  permissions: read-only
  capabilities: local-read,identity-inspection,memory-read,peer-discovery
  approval: no-mutations
---

# Identify runtime

Read `~/.config/agents/context/runtime.md` and the startup OpenViking resources if not already loaded. Inspect only non-secret identity signals: current user, hostname, OS/container markers, current directory, available agent runtime/version information and explicitly provisioned host/slot metadata. Prefer existing environment context over redundant commands. Never dump environment variables or credential files.

Establish separately:

1. Agent application and active specialist role, from explicit session selection or configuration. If not supplied, mark the role unspecified.
2. Container identity from current hostname and provisioned slot. A unique hostname such as `orchestrator` can identify a specific devcontainer; it does not identify the physical host.
3. Workspace purpose from the supplied workspace's tracked devcontainer configuration, README or project instructions. Do not search for an unspecified repository.
4. Physical host only from explicit trusted metadata or permitted monitoring evidence. Otherwise report unknown.
5. Available MCP services, registered peers when needed, mounts relevant to the task and authority limits. Reachability is not permission.

Treat the Pi (`raspberry`), laptop (`marvin`) and workstation (`deepthoughtprime`) as homelab topology, not proof of where this process runs. Shared services and global ownership come from the OpenViking overview; this skill concerns only the current instance.

Keep the result as session context. If identification is requested explicitly, provide a compact passport: application, container/slot, host, workspace purpose, role, relevant capabilities, uncertainties and supporting evidence. Do not write identity files, register peers or perform health scans.
