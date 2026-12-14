window.__ModuleLoader__.load({
  id: '@muou000/dsh-local-mcp',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } = React;
    const NS = 'projectMcp';
    const WORKSPACE_PANEL = 'project-mcp-workspace';
    const dictionaries = {
      "en": {
        "workspaceMenu": "Manage MCP",
        "workspaceTitle": "Workspace MCP",
        "workspaceDescription": "Manage MCP servers for this workspace.",
        "back": "Back to conversation",
        "refresh": "Refresh",
        "loading": "Loading MCP configuration…",
        "retry": "Retry",
        "add": "Add server",
        "edit": "Edit",
        "remove": "Delete",
        "save": "Save",
        "cancel": "Cancel",
        "saving": "Saving…",
        "name": "Server name",
        "transport": "Transport",
        "command": "Command",
        "args": "Arguments (JSON array)",
        "cwd": "Working directory",
        "env": "Environment variables (JSON object)",
        "url": "Server URL",
        "headers": "Headers (JSON object)",
        "enabled": "Enabled",
        "disabled": "Disabled",
        "enable": "Enable",
        "disable": "Disable",
        "nameExample": "project-server",
        "commandExample": "npx",
        "cwdPlaceholder": "Workspace root (default)",
        "stdio": "Local process (stdio)",
        "http": "Streamable HTTP",
        "configuration": "Configuration source",
        "workspaceFile": "Workspace file",
        "trusted": "Trusted",
        "untrusted": "Not trusted",
        "trust": "Trust this workspace",
        "revokeTrust": "Remove trust",
        "untrustedDescription": "Trust lets this workspace run MCP commands on the Host and connect to its configured servers.",
        "newSession": "Changes are saved to this workspace. Apply them to an active session below; each session keeps its own independent connections.",
        "noConnections": "There are no active server connections yet. Apply the configuration to a session or start a new session.",
        "sessions": "Active sessions",
        "sessionHint": "Choose a session explicitly, then apply this workspace configuration to it or to every active session.",
        "selectSession": "Session to update",
        "selectSessionPrompt": "Choose an active session…",
        "currentSession": "Current client session",
        "currentSessionOption": "Current session · {title}",
        "sessionOption": "{title} · session {number}",
        "sessionNumber": "Session {number}",
        "applyCurrent": "Apply to current session",
        "applySummary": "Apply finished for {count} sessions: {connected} connected, {queued} waiting for idle, {failed} failed, {other} unchanged or skipped.",
        "noSessions": "No active sessions are available for this workspace.",
        "applySelected": "Apply to selected session",
        "applyAll": "Apply to all active sessions",
        "applying": "Applying configuration…",
        "applyRisk": "Applying starts the configured servers in the selected agents. Only trusted workspace configuration is used.",
        "applyResults": "Apply results",
        "applyFailed": "Could not apply the configuration. Check the latest session status and try again.",
        "watchFailed": "Live status is temporarily unavailable; it will retry automatically.",
        "probe": "Test connection",
        "probeWorking": "Testing…",
        "probeSucceeded": "Connection test succeeded in {duration} ms.",
        "probeFailed": "Connection test failed during {stage} after {duration} ms.",
        "probeUnavailable": "The connection test could not be completed. Try again.",
        "probeStageConnect": "connect",
        "probeStageList": "tool listing",
        "probeTools": "Tools found by test",
        "probeTruncated": "More tool names were omitted.",
        "probeRisk": "A test may start the configured local process or send a request to the configured server, then closes the test connection.",
        "probeDisabledHint": "Tests use the saved configuration even when this server is disabled; testing does not enable or apply it.",
        "probeCleanupWarning": "The test connection did not confirm cleanup. Check the server process before testing again.",
        "probeVisibility": "Visibility",
        "visibilityDirect": "Directly callable",
        "visibilityProgram": "PTC only · call through run_code",
        "visibilityUnknown": "Visibility unavailable",
        "moreTools": "and {count} more",
        "stateQueued": "Waiting for the session to become idle",
        "stateSkipped": "Skipped",
        "stateUnchanged": "Already up to date",
        "connectedTools": "Connected · {count} tools",
        "trustRemoved": "Trust was removed and active project connections for this root were stopped.",
        "localTrustHint": "Create a local server configuration before trusting this workspace. Trust applies only to this workspace root and does not authorize the parent configuration shown below.",
        "readOnly": "This workspace cannot be edited from this Host.",
        "emptyTitle": "No workspace MCP servers yet",
        "emptyDescription": "Add a server to create this workspace’s MCP configuration.",
        "inheritedTitle": "Inherited project configuration",
        "inheritedDescription": "This workspace currently inherits the configuration below. Creating a workspace file replaces this inherited set; it does not merge the two files.",
        "deleteTitle": "Delete {name}?",
        "deleteDescription": "This removes the server configuration. It does not delete the external server or its data.",
        "deleteConfirm": "Delete server",
        "newEditor": "Add MCP server",
        "editEditor": "Edit {name}",
        "argsHint": "Use a JSON array of strings, for example [\"-y\", \"@example/mcp\"]. Arguments are passed without shell expansion.",
        "variablesHint": "Use ${credential:NAME} for secrets. Workspace env and headers also accept ${env:NAME} from the Host environment.",
        "secretHint": "Existing values are editable. Keep tokens in the credentials store and save references here.",
        "invalidName": "Use 1–32 letters, digits, underscores or hyphens for the server name.",
        "duplicateName": "A server with this name already exists.",
        "globalConflict": "Another MCP server already uses this name. Choose a different name.",
        "requiredCommand": "Enter the command used to start this server.",
        "requiredUrl": "Enter an absolute HTTP or HTTPS server URL.",
        "invalidJson": "{field} must contain valid JSON.",
        "invalidArgs": "Arguments must be a JSON array of strings.",
        "invalidMap": "{field} must be a JSON object whose values are strings.",
        "requestFailed": "Could not complete this operation. Refresh the page and try again.",
        "saved": "Configuration saved. Apply it to active sessions below for changes to take effect.",
        "removed": "Server removed. Apply the workspace configuration to active sessions to stop it there.",
        "enableSaved": "Server setting saved. Apply it to active sessions for this change to take effect.",
        "trustSaved": "Workspace trusted.",
        "noWorkspace": "Choose Manage MCP from a workspace’s menu.",
        "connections": "Current connections",
        "connectionHint": "Connection status and tool lists update automatically. Refresh to request a new workspace snapshot now.",
        "stateConnected": "Connected",
        "stateConnecting": "Connecting",
        "stateReconnecting": "Reconnecting",
        "stateFailed": "Failed",
        "stateWaiting": "Waiting for credentials",
        "stateClosed": "Disconnected",
        "stateIdle": "No active connection",
        "readonlyServer": "Read-only",
        "localServers": "Workspace servers",
        "localNotCreated": "The workspace configuration file has not been created.",
        "configurationError": "Configuration could not be loaded.",
        "runningCount": "{connected} of {count} sessions connected",
        "draftConflict": "This server changed or was removed. Your draft is still here, but cannot overwrite the latest configuration.",
        "reloadServer": "Discard draft and load latest",
        "conflict": "The configuration changed. Refresh to check the latest version."
      },
      "zh": {
        "workspaceMenu": "MCP 管理",
        "workspaceTitle": "工作区 MCP",
        "workspaceDescription": "管理仅用于此工作区的 MCP 服务器。",
        "back": "返回会话",
        "refresh": "刷新",
        "loading": "正在读取 MCP 配置…",
        "retry": "重试",
        "add": "添加服务器",
        "edit": "编辑",
        "remove": "删除",
        "save": "保存",
        "cancel": "取消",
        "saving": "正在保存…",
        "name": "服务器名称",
        "transport": "连接方式",
        "command": "启动命令",
        "args": "启动参数（JSON 数组）",
        "cwd": "工作目录",
        "env": "环境变量（JSON 对象）",
        "url": "服务器地址",
        "headers": "请求头（JSON 对象）",
        "enabled": "已启用",
        "disabled": "已停用",
        "enable": "启用",
        "disable": "停用",
        "nameExample": "project-server",
        "commandExample": "npx",
        "cwdPlaceholder": "默认使用工作区根目录",
        "stdio": "本地进程（stdio）",
        "http": "Streamable HTTP",
        "configuration": "配置来源",
        "workspaceFile": "工作区配置文件",
        "trusted": "已信任",
        "untrusted": "尚未信任",
        "trust": "信任此工作区",
        "revokeTrust": "取消信任",
        "untrustedDescription": "信任后，此工作区可在本机运行配置中的 MCP 命令并连接指定的服务器。",
        "newSession": "配置会保存到此工作区。可在下方选择活动会话应用；每个会话的连接彼此独立。",
        "noConnections": "当前没有活动服务器连接。可将配置应用到会话，或新建会话。",
        "sessions": "活动会话",
        "sessionHint": "明确选择一个会话，再将此工作区配置应用到该会话或所有活动会话。",
        "selectSession": "要更新的会话",
        "selectSessionPrompt": "选择活动会话…",
        "currentSession": "当前客户端会话",
        "currentSessionOption": "当前会话 · {title}",
        "sessionOption": "{title} · 会话 {number}",
        "sessionNumber": "会话 {number}",
        "applyCurrent": "应用到当前会话",
        "applySummary": "已处理 {count} 个会话：{connected} 个已连接，{queued} 个等待空闲，{failed} 个失败，{other} 个未变更或已跳过。",
        "noSessions": "此工作区当前没有可用的活动会话。",
        "applySelected": "应用到所选会话",
        "applyAll": "应用到所有活动会话",
        "applying": "正在应用配置…",
        "applyRisk": "应用操作会在所选 Agent 中启动已配置的服务器。仅使用已信任工作区中的配置。",
        "applyResults": "应用结果",
        "applyFailed": "无法应用配置。请查看最新会话状态后重试。",
        "watchFailed": "暂时无法获取实时状态，系统会自动重试。",
        "probe": "测试连接",
        "probeWorking": "正在测试…",
        "probeSucceeded": "连接测试成功，用时 {duration} 毫秒。",
        "probeFailed": "连接测试在{stage}阶段失败，用时 {duration} 毫秒。",
        "probeUnavailable": "无法完成连接测试，请重试。",
        "probeStageConnect": "连接",
        "probeStageList": "获取工具列表",
        "probeTools": "测试发现的工具",
        "probeTruncated": "还有更多工具名称未显示。",
        "probeRisk": "测试可能会启动配置的本地进程或向配置的服务器发送请求，完成后会关闭测试连接。",
        "probeDisabledHint": "即使服务器已停用，测试仍会临时使用已保存配置；测试不会启用或应用此服务器。",
        "probeCleanupWarning": "测试连接未能确认已清理。再次测试前请检查服务器进程。",
        "probeVisibility": "可见范围",
        "visibilityDirect": "可直接调用",
        "visibilityProgram": "仅限 PTC · 通过 run_code 调用",
        "visibilityUnknown": "可见范围未知",
        "moreTools": "另有 {count} 个",
        "stateQueued": "等待会话空闲",
        "stateSkipped": "已跳过",
        "stateUnchanged": "已是最新状态",
        "connectedTools": "已连接 · {count} 个工具",
        "trustRemoved": "已取消信任，并关闭此配置根目录的现有项目连接。",
        "localTrustHint": "请先为本工作区创建服务器配置，再信任此工作区。信任只适用于此工作区根目录，不会授权下方显示的父目录配置。",
        "readOnly": "当前 Host 无法编辑此工作区配置。",
        "emptyTitle": "尚未配置工作区 MCP",
        "emptyDescription": "添加一个服务器，即可创建此工作区的 MCP 配置。",
        "inheritedTitle": "继承的项目配置",
        "inheritedDescription": "此工作区当前继承下面的配置。创建本工作区配置后会替代这组继承配置，两个文件不会自动合并。",
        "deleteTitle": "删除 {name}？",
        "deleteDescription": "此操作只删除服务器配置，不会删除外部服务器或它的数据。",
        "deleteConfirm": "确认删除服务器",
        "newEditor": "添加 MCP 服务器",
        "editEditor": "编辑 {name}",
        "argsHint": "填写字符串 JSON 数组，例如 [\"-y\", \"@example/mcp\"]。参数不会经过 shell 展开。",
        "variablesHint": "秘密值建议使用 ${credential:NAME} 引用。工作区环境变量和请求头也支持从 Host 环境读取 ${env:NAME}。",
        "secretHint": "已有配置值可编辑。请将令牌保存在凭据管理中，在这里保存引用。",
        "invalidName": "服务器名称应为 1–32 个字母、数字、下划线或短横线。",
        "duplicateName": "此名称的服务器已存在。",
        "globalConflict": "此名称已被其他 MCP 服务使用，请更换名称。",
        "requiredCommand": "请填写用于启动此服务器的命令。",
        "requiredUrl": "请填写绝对 HTTP 或 HTTPS 服务器地址。",
        "invalidJson": "{field} 必须是有效 JSON。",
        "invalidArgs": "启动参数必须是由字符串组成的 JSON 数组。",
        "invalidMap": "{field} 必须是值均为字符串的 JSON 对象。",
        "requestFailed": "未能完成此操作，请刷新后重试。",
        "saved": "配置已保存。请在下方应用到活动会话，使更改生效。",
        "removed": "服务器配置已移除。请将工作区配置应用到活动会话，以停止其中的该服务。",
        "enableSaved": "服务器设置已保存。请应用到活动会话，使更改生效。",
        "trustSaved": "已信任此工作区。",
        "noWorkspace": "请从工作区菜单中选择「MCP 管理」。",
        "connections": "当前连接",
        "connectionHint": "连接状态和工具列表会自动更新。点击刷新可立即重新读取工作区快照。",
        "stateConnected": "已连接",
        "stateConnecting": "连接中",
        "stateReconnecting": "正在重连",
        "stateFailed": "连接失败",
        "stateWaiting": "等待凭据",
        "stateClosed": "未连接",
        "stateIdle": "暂无活动连接",
        "readonlyServer": "只读",
        "localServers": "工作区服务器",
        "localNotCreated": "尚未创建工作区配置文件。",
        "configurationError": "无法读取配置。",
        "runningCount": "已连接 {connected}/{count} 个会话",
        "draftConflict": "此服务已被修改或删除。草稿已保留，不能直接覆盖最新配置。",
        "reloadServer": "放弃草稿并载入最新配置",
        "conflict": "配置已更改，请刷新以核对最新版本。"
      }
    };

    const CSS = `
.pmcp-page{container-type:inline-size;box-sizing:border-box;height:100%;overflow:auto;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);padding:28px clamp(20px,4vw,48px) 48px;padding-top:calc(28px + var(--dsh-frame-top-clearance,0px));font-size:14px;line-height:1.5}
.pmcp-body{max-width:960px;margin:0 auto}.pmcp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;flex-wrap:wrap;margin-bottom:28px;padding-inline-start:var(--dsh-frame-leading-clearance,0px)}
.pmcp-title{display:flex;gap:10px;align-items:center;margin:10px 0 4px;font-size:24px;font-weight:600;letter-spacing:0}.pmcp-desc,.pmcp-muted{color:var(--dsw-alias-label-secondary);margin:0}.pmcp-caption{font-size:12px;color:var(--dsw-alias-label-secondary)}
.pmcp-toolbar,.pmcp-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pmcp-toolbar{padding-top:12px}.pmcp-btn{font:inherit;line-height:20px;min-height:32px;padding:5px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.pmcp-btn:disabled{opacity:.45;cursor:default}.pmcp-btn[data-primary]{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}.pmcp-btn[data-danger]{color:var(--dsw-alias-state-error-primary)}
.pmcp-btn:focus-visible,.pmcp-field input:focus-visible,.pmcp-field select:focus-visible,.pmcp-field textarea:focus-visible,.pmcp-switch input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.pmcp-back{border:0;background:none;padding:0;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer}
.pmcp-card{padding:18px 20px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);margin-bottom:20px}.pmcp-card h2{font-size:15px;line-height:22px;margin:0 0 12px;font-weight:600}.pmcp-summary{display:flex;gap:20px;justify-content:space-between;align-items:flex-start}.pmcp-path{display:block;font-family:monospace;font-size:12px;overflow-wrap:anywhere;margin-top:5px;color:var(--dsw-alias-label-secondary)}
.pmcp-badge{display:inline-flex;align-items:center;border-radius:5px;padding:2px 7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}.pmcp-badge[data-trusted]{color:var(--dsw-alias-state-success-primary)}.pmcp-badge[data-warning]{color:var(--dsw-alias-state-warn-primary)}
.pmcp-note{padding:12px 14px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:13px;margin:12px 0 0}.pmcp-notice{margin-bottom:18px}.pmcp-error{color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;overflow-wrap:anywhere}.pmcp-notice[data-success]{color:var(--dsw-alias-state-success-primary)}
.pmcp-list{list-style:none;padding:0;margin:0}.pmcp-row{display:flex;gap:16px;align-items:center;justify-content:space-between;padding:15px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}.pmcp-row:last-child{border-bottom:0}.pmcp-server{min-width:0;flex:1}.pmcp-server-name{font-size:14px;font-weight:600;overflow-wrap:anywhere}.pmcp-server-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:5px}.pmcp-endpoint{max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--dsw-alias-label-secondary)}
.pmcp-switch{display:inline-flex;align-items:center;gap:7px;font-size:12px;cursor:pointer}.pmcp-switch input{appearance:none;position:relative;box-sizing:border-box;width:28px;height:16px;margin:0;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-2);cursor:pointer}.pmcp-switch input::before{content:'';position:absolute;width:10px;height:10px;left:2px;top:2px;border-radius:50%;background:var(--dsw-alias-label-secondary)}.pmcp-switch input:checked{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}.pmcp-switch input:checked::before{left:14px;background:var(--dsw-alias-bg-base)}.pmcp-switch input:disabled{opacity:.45;cursor:default}.pmcp-empty{text-align:center;padding:32px 16px}.pmcp-empty strong{display:block;font-size:15px;font-weight:600;margin-bottom:6px}.pmcp-empty .pmcp-btn{margin-top:18px}
.pmcp-form{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.pmcp-field{display:flex;min-width:0;flex-direction:column;gap:6px;font-size:13px}.pmcp-field[data-full]{grid-column:1/-1}.pmcp-field input,.pmcp-field select,.pmcp-field textarea{box-sizing:border-box;width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;padding:8px 10px;min-height:36px}.pmcp-field textarea{font-family:monospace;line-height:1.5;resize:vertical;min-height:84px}.pmcp-form-end{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;align-items:center;padding-top:4px}.pmcp-form-note{grid-column:1/-1;margin:0;font-size:12px;color:var(--dsw-alias-label-secondary)}.pmcp-confirm{border-color:var(--dsw-alias-state-warn-primary)}.pmcp-confirm .pmcp-actions{margin-top:14px}.pmcp-form-note.pmcp-error{color:var(--dsw-alias-state-error-primary)}
.pmcp-session-controls{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:end;margin-top:14px}.pmcp-session-controls .pmcp-field{min-width:0}.pmcp-session-controls .pmcp-actions{justify-content:flex-end}.pmcp-tool-list{display:flex;flex-wrap:wrap;gap:5px;list-style:none;padding:0;margin:7px 0 0}.pmcp-tool-list code{font-size:11px;overflow-wrap:anywhere;padding:2px 5px;border-radius:4px;background:var(--dsw-alias-bg-layer-1)}.pmcp-probe-result{flex-basis:100%;padding-top:6px;color:var(--dsw-alias-label-secondary);font-size:12px}.pmcp-probe-result[data-warning]{color:var(--dsw-alias-state-warn-primary)}
@media(hover:hover){.pmcp-btn:not(:disabled):hover{background:var(--dsw-alias-bg-layer-2)}.pmcp-btn[data-primary]:not(:disabled):hover{background:var(--dsw-alias-bg-layer-2)}.pmcp-btn[data-danger]:not(:disabled):hover{background:var(--dsw-alias-bg-layer-2)}.pmcp-back:hover{color:var(--dsw-alias-label-primary)}}
@container (max-width:640px){.pmcp-head{margin-bottom:20px}.pmcp-title{font-size:21px}.pmcp-row,.pmcp-summary{align-items:flex-start;flex-direction:column;gap:12px}.pmcp-row>.pmcp-actions{width:100%;justify-content:flex-end}.pmcp-form{grid-template-columns:minmax(0,1fr)}.pmcp-field{grid-column:1/-1}.pmcp-session-controls{grid-template-columns:minmax(0,1fr)}.pmcp-session-controls .pmcp-actions{justify-content:flex-start}.pmcp-card{padding:16px}.pmcp-server,.pmcp-summary>div,.pmcp-row>div{max-width:100%}.pmcp-btn{max-width:100%;white-space:normal;overflow-wrap:anywhere}}
@media(pointer:coarse){.pmcp-field input,.pmcp-field select,.pmcp-field textarea{font-size:16px}.pmcp-btn{min-height:36px}}
`;

    function McpIcon({ size = 18 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M8 3v5m8-5v5M5 8h14v2a7 7 0 0 1-7 7v4M5 8v2a7 7 0 0 0 7 7' }));
    }

    function translatedState(value, t) {
      const state = typeof value === 'string' ? value : value?.state;
      if (state === 'connected' && Number.isInteger(value?.toolCount)) return t('connectedTools', { count: value.toolCount });
      const keys = { connected: 'stateConnected', connecting: 'stateConnecting', reconnecting: 'stateReconnecting', failed: 'stateFailed', queued: 'stateQueued', skipped: 'stateSkipped', unchanged: 'stateUnchanged', idle: 'stateIdle', 'waiting-credentials': 'stateWaiting', closing: 'stateClosed', closed: 'stateClosed', disconnected: 'stateClosed', stopped: 'stateClosed' };
      return t(keys[state] || 'stateIdle');
    }

    function selectableSessions(sessions) {
      return Array.isArray(sessions) ? sessions.filter(session => typeof session?.sessionId === 'string' && session.sessionId.length > 0) : [];
    }

    function mainViewSession(byId) {
      const candidates = Object.values(byId || {}).filter(session => (session?.retainedBy?.mainView ?? 0) > 0);
      return candidates.length === 1 ? candidates[0] : undefined;
    }

    function sessionOptionLabel(session, clientSessions, currentSessionId, index, t) {
      const rawTitle = clientSessions?.[session.sessionId]?.title;
      const title = typeof rawTitle === 'string' ? rawTitle.trim() : '';
      if (session.sessionId === currentSessionId) return t('currentSessionOption', { title: title || t('sessionNumber', { number: index + 1 }) });
      return title ? t('sessionOption', { title, number: index + 1 }) : t('sessionNumber', { number: index + 1 });
    }

    function preferredSessionId(selectedSessionId, currentSessionId, sessions, selectionTouched) {
      const available = selectableSessions(sessions);
      if (!selectionTouched && available.some(session => session.sessionId === currentSessionId)) return currentSessionId;
      return available.some(session => session.sessionId === selectedSessionId) ? selectedSessionId : '';
    }

    function canApplySessions(trusted, sessions) {
      return !!trusted && selectableSessions(sessions).length > 0;
    }

    function canProbeServer(server, { trusted, busy, pending } = {}) {
      return !!trusted && !busy && !pending && !!server?.name;
    }

    function visibilityKey(visibility) {
      return visibility === 'direct' ? 'visibilityDirect' : visibility === 'program' ? 'visibilityProgram' : 'visibilityUnknown';
    }

    function reconnectPayload(sessionId, revision) {
      return { revision, ...(typeof sessionId === 'string' && sessionId ? { sessionId } : {}) };
    }

    function mergeWatchSnapshot(snapshot, update) {
      if (!snapshot || !update || typeof update !== 'object') return snapshot;
      return { ...snapshot,
        sessions: Array.isArray(update.sessions) ? update.sessions : snapshot.sessions,
        connections: Array.isArray(update.connections) ? update.connections : snapshot.connections,
        statusRevision: typeof update.statusRevision === 'string' ? update.statusRevision : snapshot.statusRevision };
    }

    function connectionToolDetails(connection) {
      const names = Array.isArray(connection?.tools) ? connection.tools.filter(name => typeof name === 'string') : [];
      const toolCount = Number.isSafeInteger(connection?.toolCount) && connection.toolCount >= 0 ? connection.toolCount : names.length;
      return { toolCount, tools: names.slice(0, 12), more: Math.max(0, names.length - 12) };
    }

    function probeSummary(result, t) {
      const duration = Number.isFinite(result?.durationMs) ? Math.max(0, Math.round(result.durationMs)) : 0;
      const stage = result?.stage === 'list' ? t('probeStageList') : t('probeStageConnect');
      const tools = Array.isArray(result?.toolNames) ? result.toolNames.filter(name => typeof name === 'string').slice(0, 12) : [];
      const fullCount = Array.isArray(result?.toolNames) ? result.toolNames.filter(name => typeof name === 'string').length : 0;
      return { label: result?.ok ? t('probeSucceeded', { duration }) : t('probeFailed', { stage, duration }), tools,
        more: Math.max(0, fullCount - tools.length), truncated: !!result?.truncated,
        cleanupWarning: !!result?.cleanupFailed || result?.closeConfirmed === false };
    }

    function applyOutcomeSummary(results, t) {
      const safe = Array.isArray(results) ? results : [];
      const count = state => safe.filter(result => result?.state === state).length;
      const connected = count('connected');
      const queued = count('queued');
      const failed = count('failed');
      return t('applySummary', { count: safe.length, connected, queued, failed, other: safe.length - connected - queued - failed });
    }

    function createApi(connection, t) {
      return async (method, payload, signal, timeoutMs) => {
        const controller = timeoutMs ? new AbortController() : null;
        let timer;
        let forwardAbort;
        if (controller) {
          if (signal?.aborted) controller.abort(signal.reason);
          else if (signal) {
            forwardAbort = () => controller.abort(signal.reason);
            signal.addEventListener('abort', forwardAbort, { once: true });
          }
          timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
        }
        try {
          const result = await connection.rpc.call('/api', `dsh-local-mcp/manage/${method}`, payload, controller?.signal || signal);
          if (!result?.ok) {
            const error = new Error(result?.error?.message || t('requestFailed'));
            error.code = result?.error?.code;
            throw error;
          }
          return result.value;
        } finally {
          if (timer !== undefined) clearTimeout(timer);
          if (forwardAbort) signal.removeEventListener('abort', forwardAbort);
        }
      };
    }

    function serverDraft(row, revision) {
      const config = row?.config || {};
      return { originalName: row?.name, revision, name: row?.name || '', transport: config.transport || (config.url || config.headers ? 'streamable-http' : 'stdio'), enabled: config.enabled !== false,
        command: config.command || '', args: JSON.stringify(config.args || [], null, 2), env: JSON.stringify(config.env || {}, null, 2),
        cwd: config.cwd || '', url: config.url || '', headers: JSON.stringify(config.headers || {}, null, 2), original: config };
    }

    function draftChanged(draft, snapshot) {
      if (!draft?.originalName || draft.revision === snapshot.revision) return false;
      const row = snapshot.servers.find(item => item.name === draft.originalName);
      return !row || JSON.stringify(row.config) !== JSON.stringify(draft.original);
    }

    function parseJson(value, field, t) {
      try { return JSON.parse(value.trim() || (field === 'args' ? '[]' : '{}')); }
      catch { throw new Error(t('invalidJson', { field: t(field) })); }
    }

    function parseMap(draft, field, t) {
      const map = parseJson(draft[field], field, t);
      if (!map || Array.isArray(map) || typeof map !== 'object' || Object.values(map).some(value => typeof value !== 'string')) throw new Error(t('invalidMap', { field: t(field) }));
      return map;
    }

    function buildServer(draft, snapshot, t) {
      const name = draft.name.trim();
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(name)) throw new Error(t('invalidName'));
      if (snapshot.servers.some(row => row.name === name && row.name !== draft.originalName)) throw new Error(t('duplicateName'));
      if (snapshot.globalNames?.includes(name)) throw new Error(t('globalConflict'));
      const config = { ...draft.original, transport: draft.transport, enabled: draft.enabled };
      if (draft.transport === 'stdio') {
        delete config.url; delete config.headers;
        if (draft.enabled && !draft.command.trim()) throw new Error(t('requiredCommand'));
        if (draft.command.trim()) config.command = draft.command.trim(); else delete config.command;
        const args = parseJson(draft.args, 'args', t);
        if (!Array.isArray(args) || args.some(value => typeof value !== 'string')) throw new Error(t('invalidArgs'));
        config.args = args;
        config.env = parseMap(draft, 'env', t);
        if (draft.cwd.trim()) config.cwd = draft.cwd.trim(); else delete config.cwd;
      } else {
        delete config.command; delete config.args; delete config.env; delete config.cwd;
        if (draft.url.trim()) {
          let url;
          try { url = new URL(draft.url.trim()); } catch { throw new Error(t('requiredUrl')); }
          if (!/^https?:\/\//i.test(draft.url.trim()) || !['http:', 'https:'].includes(url.protocol)) throw new Error(t('requiredUrl'));
          config.url = draft.url.trim();
        } else if (draft.enabled) throw new Error(t('requiredUrl')); else delete config.url;
        config.headers = parseMap(draft, 'headers', t);
      }
      return { name, config };
    }

    function Editor({ draft, setDraft, busy, loading, error, stale, onReload, onSave, onCancel, t }) {
      const id = useId();
      const firstInput = useRef(null);
      useEffect(() => { firstInput.current?.focus(); }, []);
      const change = key => event => setDraft(previous => ({ ...previous, [key]: event.target.value }));
      const field = (key, { full = false, area = false, placeholder } = {}) => {
        const control = area ? 'textarea' : 'input';
        return h('label', { className: 'pmcp-field', 'data-full': full || undefined, htmlFor: `${id}-${key}` },
          h('span', null, t(key)), h(control, { id: `${id}-${key}`, value: draft[key], onChange: change(key), disabled: busy, rows: area ? 3 : undefined,
            spellCheck: false, autoComplete: 'off', placeholder, ref: key === 'name' ? firstInput : undefined }));
      };
      return h('section', { className: 'pmcp-card', 'aria-label': t(draft.originalName ? 'editEditor' : 'newEditor', { name: draft.originalName }) },
        h('h2', null, t(draft.originalName ? 'editEditor' : 'newEditor', { name: draft.originalName })),
        h('form', { className: 'pmcp-form', onSubmit: event => { event.preventDefault(); onSave(); } },
          field('name', { placeholder: t('nameExample') }),
          h('label', { className: 'pmcp-field', htmlFor: `${id}-transport` }, h('span', null, t('transport')),
            h('select', { id: `${id}-transport`, value: draft.transport, disabled: busy, onChange: change('transport') },
              h('option', { value: 'stdio' }, t('stdio')), h('option', { value: 'streamable-http' }, t('http')))),
          draft.transport === 'stdio'
            ? h(React.Fragment, null, field('command', { full: true, placeholder: t('commandExample') }), field('args', { full: true, area: true }),
              h('p', { className: 'pmcp-form-note' }, t('argsHint')), field('cwd', { full: true, placeholder: t('cwdPlaceholder') }), field('env', { full: true, area: true }))
            : h(React.Fragment, null, field('url', { full: true, placeholder: 'https://mcp.example.com/mcp' }), field('headers', { full: true, area: true })),
          h('p', { className: 'pmcp-form-note' }, t('variablesHint')),
          h('p', { className: 'pmcp-form-note' }, t('secretHint')),
          h('label', { className: 'pmcp-switch' }, h('input', { type: 'checkbox', role: 'switch', 'aria-checked': draft.enabled, checked: draft.enabled, disabled: busy,
            onChange: event => setDraft(previous => ({ ...previous, enabled: event.target.checked })) }), t('enabled')),
          error || stale ? h('div', { className: 'pmcp-form-note pmcp-error', role: 'alert' }, error || t('draftConflict')) : null,
          h('div', { className: 'pmcp-form-end' },
            stale && onReload ? h('button', { type: 'button', className: 'pmcp-btn', disabled: busy || loading, onClick: onReload }, t('reloadServer')) : null,
            h('button', { type: 'button', className: 'pmcp-btn', disabled: busy, onClick: onCancel }, t('cancel')),
            h('button', { type: 'submit', className: 'pmcp-btn', 'data-primary': true, disabled: busy || loading || stale }, t(busy ? 'saving' : 'save')))));
    }

    function ServerRows({ rows, snapshot, readonly, busy, trusted, probePending, probeResults, onProbe, onEdit, onDelete, onToggle, t }) {
      const byServer = Map.groupBy(snapshot.connections || [], connection => connection.serverName);
      return h('ul', { className: 'pmcp-list' }, rows.map(row => {
        const config = row.config || {};
        const connections = byServer.get(row.name) || [];
        const tested = probeResults?.[row.name]?.revision === snapshot.revision ? probeResults[row.name] : null;
        const testSummary = tested && !tested.error ? probeSummary(tested, t) : null;
        const status = connections.length > 1
          ? t('runningCount', { connected: connections.filter(item => item.state === 'connected').length, count: connections.length })
          : translatedState(connections[0], t);
        // Avoid displaying query-string credentials or process arguments in the list.
        let endpoint = config.transport === 'stdio' ? config.command : undefined;
        if (config.url) { try { const parsed = new URL(config.url); endpoint = `${parsed.protocol}//${parsed.host}${parsed.pathname}`; } catch { endpoint = undefined; } }
        return h('li', { key: row.name, className: 'pmcp-row' },
          h('div', { className: 'pmcp-server' },
            h('span', { className: 'pmcp-server-name' }, row.name),
            h('div', { className: 'pmcp-server-meta' },
              h('span', { className: 'pmcp-badge' }, config.transport || 'MCP'),
              readonly ? h('span', { className: 'pmcp-badge' }, t('readonlyServer')) : null,
              h('span', { className: 'pmcp-caption' }, config.enabled === false ? t('disabled') : status)),
            endpoint ? h('div', { className: 'pmcp-endpoint', title: endpoint }, endpoint) : null,
            config.enabled === false && onProbe ? h('div', { className: 'pmcp-caption' }, t('probeDisabledHint')) : null),
          readonly ? null : h('div', { className: 'pmcp-actions' },
            h('label', { className: 'pmcp-switch' }, h('input', { type: 'checkbox', role: 'switch', 'aria-checked': config.enabled !== false, checked: config.enabled !== false, disabled: busy,
              'aria-label': `${t(config.enabled === false ? 'enable' : 'disable')} ${row.name}`, onChange: event => onToggle(row, event.target.checked) })),
            h('button', { type: 'button', className: 'pmcp-btn', disabled: busy, onClick: () => onEdit(row) }, t('edit')),
            onProbe ? h('button', { type: 'button', className: 'pmcp-btn', disabled: !canProbeServer(row, { trusted, busy, pending: !!probePending }), 'aria-label': `${t('probe')} ${row.name}`, onClick: () => onProbe(row) }, t(probePending === row.name ? 'probeWorking' : 'probe')) : null,
            h('button', { type: 'button', className: 'pmcp-btn', 'data-danger': true, disabled: busy, onClick: () => onDelete(row) }, t('remove'))),
          probePending === row.name ? h('p', { className: 'pmcp-probe-result', role: 'status' }, t('probeWorking')) : tested
            ? tested.error ? h('p', { className: 'pmcp-probe-result', role: 'alert' }, t('probeUnavailable'))
              : h('div', { className: 'pmcp-probe-result', role: testSummary.cleanupWarning || !tested.ok ? 'alert' : 'status', 'data-warning': testSummary.cleanupWarning || !tested.ok || undefined },
                h('div', null, testSummary.label),
                testSummary.cleanupWarning ? h('div', null, t('probeCleanupWarning')) : null,
                testSummary.tools.length ? h('div', null, t('probeTools'), h('ul', { className: 'pmcp-tool-list' }, testSummary.tools.map(name => h('li', { key: name }, h('code', null, name)))),
                  testSummary.more || testSummary.truncated ? h('p', { className: 'pmcp-caption' }, t('moreTools', { count: testSummary.more }), testSummary.truncated ? ` · ${t('probeTruncated')}` : '') : null) : null)
            : null);
      }));
    }

    function Manager({ workspaceId, drafts, api, back, t, currentSessionId, clientSessions }) {
      const [snapshot, setSnapshot] = useState(null);
      const [loading, setLoading] = useState(true);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [notice, setNotice] = useState('');
      const [selectedSessionId, setSelectedSessionId] = useState(currentSessionId || '');
      const [sessionSelectionTouched, setSessionSelectionTouched] = useState(false);
      const [applyPending, setApplyPending] = useState(false);
      const [applyResults, setApplyResults] = useState(null);
      const [applyError, setApplyError] = useState(false);
      const [watchError, setWatchError] = useState(false);
      const [probePending, setProbePending] = useState('');
      const [probeResults, setProbeResults] = useState({});
      const [draft, setDraft] = useState(() => drafts?.get(workspaceId) ?? null);
      useEffect(() => {
        if (draft) drafts?.set(workspaceId, draft);
        else drafts?.delete(workspaceId);
      }, [draft, drafts, workspaceId]);
      const [confirmation, setConfirmation] = useState(null);
      const confirmationRef = useRef(null);
      useEffect(() => {
        if (!confirmation) return;
        confirmationRef.current?.focus();
        confirmationRef.current?.scrollIntoView({ block: 'nearest' });
      }, [confirmation]);
      const active = useRef(true);
      const pending = useRef(null);
      const applyRef = useRef(null);
      const probeRef = useRef(null);
      const busyRef = useRef(false);
      const sequence = useRef(0);
      const load = useCallback(async () => {
        pending.current?.abort(); const controller = new AbortController(); pending.current = controller;
        const request = ++sequence.current; setLoading(true); setError(''); setNotice(''); setConfirmation(null);
        try {
          const value = await api('getWorkspace', { workspaceId }, controller.signal);
          if (active.current && request === sequence.current && !controller.signal.aborted) setSnapshot(value);
        } catch (reason) { if (active.current && !controller.signal.aborted) setError(reason?.message || t('configurationError')); }
        finally { if (active.current && request === sequence.current) setLoading(false); }
      }, [api, workspaceId, t]);
      useEffect(() => {
        active.current = true;
        if (workspaceId) void load(); else setLoading(false);
        return () => { active.current = false; pending.current?.abort(); applyRef.current?.abort(); probeRef.current?.abort(); sequence.current++; };
      }, [load, workspaceId]);
      useEffect(() => {
        if (!workspaceId || !snapshot || typeof snapshot.statusRevision !== 'string') return;
        let stopped = false;
        let timer;
        let controller;
        let revision = snapshot.statusRevision;
        let failures = 0;
        const poll = async () => {
          if (stopped) return;
          controller = new AbortController();
          try {
            const value = await api('watchConnections', { workspaceId, statusRevision: revision }, controller.signal, 30_000);
            if (stopped || controller.signal.aborted) return;
            failures = 0;
            setWatchError(false);
            if (typeof value?.statusRevision === 'string') revision = value.statusRevision;
            setSnapshot(current => current?.workspaceId === workspaceId ? mergeWatchSnapshot(current, value) : current);
          } catch {
            if (stopped || controller.signal.aborted) return;
            failures++;
            setWatchError(true);
          }
          if (stopped) return;
          const delay = failures ? Math.min(30_000, 1_000 * 2 ** Math.min(failures - 1, 5)) : 0;
          timer = setTimeout(() => { void poll(); }, delay);
        };
        void poll();
        return () => { stopped = true; clearTimeout(timer); controller?.abort(); };
      }, [api, workspaceId, !!snapshot, t]);
      const sessions = selectableSessions(snapshot?.sessions);
      useEffect(() => {
        const next = preferredSessionId(selectedSessionId, currentSessionId, snapshot?.sessions, sessionSelectionTouched);
        if (next !== selectedSessionId) setSelectedSessionId(next);
      }, [selectedSessionId, currentSessionId, snapshot?.sessions, sessionSelectionTouched]);
      const mutate = async (method, payload, success) => {
        if (busyRef.current || loading || applyRef.current) return;
        pending.current?.abort(); sequence.current++; setLoading(false);
        busyRef.current = true; setBusy(true); setError(''); setNotice('');
        probeRef.current?.abort(); probeRef.current = null; setProbePending(''); setProbeResults({});
        setApplyResults(null); setApplyError(false);
        const controller = new AbortController(); pending.current = controller;
        try {
          const value = await api(method, { workspaceId, ...payload }, controller.signal);
          if (!active.current || controller.signal.aborted) return;
          setSnapshot(value); setDraft(null); setConfirmation(null); setNotice(t(success));
        } catch (reason) {
          if (active.current && !controller.signal.aborted) setError(reason?.code === 'project-mcp/conflict' ? t('conflict') : reason?.message || t('requestFailed'));
        }
        finally { busyRef.current = false; if (active.current) setBusy(false); }
      };
      const applyConfiguration = async sessionId => {
        if (!snapshot?.trusted || !snapshot.revision || loading || busyRef.current || applyRef.current || draft || confirmation
          || (sessionId && !sessions.some(session => session.sessionId === sessionId)) || (!sessionId && !canApplySessions(snapshot.trusted, sessions))) return;
        const controller = new AbortController(); applyRef.current = controller;
        setApplyPending(true); setApplyError(false); setApplyResults(null);
        try {
          const value = await api('reconnect', { workspaceId, ...reconnectPayload(sessionId, snapshot.revision) }, controller.signal, 60_000);
          if (!active.current || controller.signal.aborted) return;
          const results = Array.isArray(value?.results) ? value.results : [];
          setApplyResults(results);
          setSnapshot(current => {
            if (!current) return current;
            const bySession = new Map(results.filter(item => typeof item?.sessionId === 'string').map(item => [item.sessionId, item]));
            return { ...current, sessions: selectableSessions(current.sessions).map(session => {
              const result = bySession.get(session.sessionId);
              return result && typeof result.state === 'string' ? { ...session, state: result.state } : session;
            }) };
          });
        } catch {
          if (active.current && !controller.signal.aborted) setApplyError(true);
        } finally {
          if (applyRef.current === controller) applyRef.current = null;
          if (active.current) setApplyPending(false);
        }
      };
      const testServer = async row => {
        if (!snapshot?.trusted || !snapshot.revision || probeRef.current || loading || busyRef.current) return;
        const controller = new AbortController(); probeRef.current = controller;
        const revision = snapshot.revision;
        setProbePending(row.name);
        setProbeResults(previous => ({ ...previous, [row.name]: null }));
        try {
          const value = await api('probeServer', { workspaceId, name: row.name, revision }, controller.signal, 60_000);
          if (!active.current || controller.signal.aborted) return;
          setProbeResults(previous => ({ ...previous, [row.name]: { ...value, revision } }));
        } catch {
          if (active.current && !controller.signal.aborted) setProbeResults(previous => ({ ...previous, [row.name]: { error: true, revision } }));
        } finally {
          if (probeRef.current === controller) probeRef.current = null;
          if (active.current) setProbePending('');
        }
      };
      const applySelected = () => { if (selectedSessionId) void applyConfiguration(selectedSessionId); };
      const applyCurrent = () => {
        if (currentSessionId && sessions.some(session => session.sessionId === currentSessionId)) void applyConfiguration(currentSessionId);
      };
      const applyAll = () => { void applyConfiguration(undefined); };
      const edit = row => { setConfirmation(null); setError(''); setNotice(''); setDraft(serverDraft(row, snapshot.revision)); };
      const toggleTrust = () => mutate('setTrusted', { trusted: !snapshot.trusted }, snapshot.trusted ? 'trustRemoved' : 'trustSaved');
      const requestDelete = row => { setConfirmation({ name: row.name, revision: snapshot.revision }); setError(''); setNotice(''); };
      const confirmDelete = () => mutate('removeServer', confirmation, 'removed');
      const stale = !!snapshot && draftChanged(draft, snapshot);
      const latest = stale && snapshot.servers.find(row => row.name === draft.originalName);
      const save = () => {
        if (stale || loading) return;
        try {
          const server = buildServer(draft, snapshot, t);
          void mutate('upsertServer', { ...server, revision: snapshot.revision, ...(draft.originalName ? { originalName: draft.originalName } : {}) }, 'saved');
        } catch (reason) { setError(reason.message); }
      };
      const writable = snapshot?.writable !== false;
      const locked = loading || busy || applyPending || !!probePending || !!draft || !!confirmation;
      return h('section', { className: 'pmcp-page', 'aria-label': t('workspaceTitle') }, h('style', null, CSS), h('div', { className: 'pmcp-body' },
        h('header', { className: 'pmcp-head' },
          h('div', null, h('button', { type: 'button', className: 'pmcp-back', onClick: back }, `← ${t('back')}`),
            h('h1', { className: 'pmcp-title' }, h(McpIcon, { size: 24 }), t('workspaceTitle')),
            h('p', { className: 'pmcp-desc' }, snapshot?.workspaceName || t('workspaceDescription'))),
          h('div', { className: 'pmcp-toolbar' },
            h('button', { type: 'button', className: 'pmcp-btn', disabled: loading || busy, onClick: () => { void load(); } }, t('refresh')),
            h('button', { type: 'button', className: 'pmcp-btn', 'data-primary': true, disabled: !snapshot || !writable || locked, onClick: () => edit(null) }, `+ ${t('add')}`))),
        error && (!draft || !snapshot) ? h('div', { className: 'pmcp-card pmcp-error pmcp-notice', role: 'alert' }, error,
          !snapshot ? h('div', { className: 'pmcp-actions' }, h('button', { type: 'button', className: 'pmcp-btn', disabled: loading, onClick: () => { void load(); } }, t('retry'))) : null) : null,
        notice ? h('div', { className: 'pmcp-notice', role: 'status', 'data-success': true }, notice) : null,
        loading || busy ? h('p', { role: 'status', className: 'pmcp-muted' }, t(loading ? 'loading' : 'saving')) : null,
        !workspaceId ? h('p', { className: 'pmcp-muted' }, t('noWorkspace')) : null,
        snapshot ? h(React.Fragment, null,
          h('section', { className: 'pmcp-card' },
            h('div', { className: 'pmcp-summary' }, h('div', null,
              h('div', { className: 'pmcp-caption' }, t('configuration')),
              h('strong', null, t('workspaceFile')),
              snapshot.path ? h('code', { className: 'pmcp-path' }, snapshot.path) : null,
              !snapshot.exists ? h('p', { className: 'pmcp-caption' }, t('localNotCreated')) : null),
              (snapshot.exists || snapshot.trusted) ? h('div', { className: 'pmcp-actions' }, h('span', { className: 'pmcp-badge', 'data-trusted': snapshot.trusted || undefined, 'data-warning': !snapshot.trusted || undefined }, t(snapshot.trusted ? 'trusted' : 'untrusted')),
                h('button', { type: 'button', className: 'pmcp-btn', disabled: locked || !writable, onClick: toggleTrust }, t(snapshot.trusted ? 'revokeTrust' : 'trust'))) : null),
            !writable ? h('p', { className: 'pmcp-note' }, t('readOnly')) : null,
            !snapshot.trusted && snapshot.inherited ? h('p', { className: 'pmcp-note' }, t('localTrustHint')) : null,
            snapshot.exists && !snapshot.trusted ? h('p', { className: 'pmcp-note' }, t('untrustedDescription')) : null,
            h('p', { className: 'pmcp-note' }, t('newSession'))),
          confirmation ? h('section', { className: 'pmcp-card pmcp-confirm', ref: confirmationRef, tabIndex: -1, role: 'alert', 'aria-live': 'polite' },
            h('h2', null, t('deleteTitle', { name: confirmation.name })),
            h('p', { className: 'pmcp-muted' }, t('deleteDescription')),
            h('div', { className: 'pmcp-actions' }, h('button', { type: 'button', className: 'pmcp-btn', disabled: busy, onClick: () => setConfirmation(null) }, t('cancel')),
              h('button', { type: 'button', className: 'pmcp-btn', 'data-danger': true, disabled: busy, onClick: confirmDelete }, t('deleteConfirm')))) : null,
          draft ? h(Editor, { draft, setDraft, busy, loading, stale, error, onReload: latest ? () => edit(latest) : null,
            onSave: save, onCancel: () => { setDraft(null); setError(''); }, t }) : null,
          h('section', { className: 'pmcp-card' }, h('h2', null, t('localServers')),
            snapshot.trusted && snapshot.servers?.length ? h('p', { className: 'pmcp-note' }, t('probeRisk')) : null,
            snapshot.servers?.length
              ? h(ServerRows, { rows: snapshot.servers, snapshot, readonly: !writable, busy: locked, trusted: snapshot.trusted, probePending, probeResults, onProbe: testServer, t, onEdit: edit,
                onDelete: requestDelete,
                onToggle: (row, enabled) => { void mutate('setEnabled', { revision: snapshot.revision, name: row.name, enabled }, 'enableSaved'); } })
              : h('div', { className: 'pmcp-empty' }, h('strong', null, t('emptyTitle')),
                h('p', { className: 'pmcp-muted' }, t('emptyDescription')),
                h('button', { type: 'button', className: 'pmcp-btn', disabled: !writable || locked, onClick: () => edit(null) }, `+ ${t('add')}`))),
          snapshot.inherited ? h('section', { className: 'pmcp-card' }, h('h2', null, t('inheritedTitle')),
            h('p', { className: 'pmcp-muted' }, t('inheritedDescription')), h('code', { className: 'pmcp-path' }, snapshot.inherited.path),
            h(ServerRows, { rows: snapshot.inherited.servers || [], snapshot, readonly: true, t })) : null,
          snapshot.sessions?.length || snapshot.trusted ? h('section', { className: 'pmcp-card' }, h('h2', null, t('sessions')),
            h('p', { className: 'pmcp-caption' }, t('sessionHint')),
            snapshot.trusted ? h('p', { className: 'pmcp-note' }, t('applyRisk')) : null,
            currentSessionId && sessions.some(session => session.sessionId === currentSessionId)
              ? h('p', { className: 'pmcp-caption' }, `${t('currentSession')}: ${clientSessions?.[currentSessionId]?.title || t('sessionNumber', { number: sessions.findIndex(session => session.sessionId === currentSessionId) + 1 })}`, h('code', { className: 'pmcp-path' }, currentSessionId)) : null,
            h('div', { className: 'pmcp-session-controls' },
              h('label', { className: 'pmcp-field', htmlFor: 'pmcp-session-select' }, h('span', null, t('selectSession')),
                h('select', { id: 'pmcp-session-select', value: selectedSessionId, disabled: locked || !snapshot.trusted || !sessions.length,
                  onChange: event => { setSessionSelectionTouched(true); setSelectedSessionId(event.target.value); } },
                  h('option', { value: '' }, t('selectSessionPrompt')),
                  sessions.map((session, index) => h('option', { key: session.sessionId, value: session.sessionId }, `${sessionOptionLabel(session, clientSessions, currentSessionId, index, t)} · ${translatedState(session, t)}`)))),
              h('div', { className: 'pmcp-actions' },
                h('button', { type: 'button', className: 'pmcp-btn', disabled: locked || !snapshot.trusted || !currentSessionId || !sessions.some(session => session.sessionId === currentSessionId), onClick: applyCurrent }, t('applyCurrent')),
                h('button', { type: 'button', className: 'pmcp-btn', disabled: locked || !snapshot.trusted || !selectedSessionId || !sessions.some(session => session.sessionId === selectedSessionId), onClick: applySelected }, t('applySelected')),
                h('button', { type: 'button', className: 'pmcp-btn', 'data-primary': true, disabled: locked || !canApplySessions(snapshot.trusted, sessions), onClick: applyAll }, t('applyAll')))),
            applyPending ? h('p', { className: 'pmcp-muted', role: 'status' }, t('applying')) : null,
            applyError ? h('p', { className: 'pmcp-note pmcp-error', role: 'alert' }, t('applyFailed')) : null,
            !sessions.length ? h('p', { className: 'pmcp-note', role: 'status' }, t('noSessions'))
              : h('ul', { className: 'pmcp-list' }, sessions.map(session => h('li', { className: 'pmcp-row', key: session.sessionId },
                h('div', { className: 'pmcp-server' }, h('strong', null, clientSessions?.[session.sessionId]?.title || t('sessionNumber', { number: sessions.indexOf(session) + 1 })),
                  h('code', { className: 'pmcp-path' }, session.sessionId)), h('span', { className: 'pmcp-badge' }, translatedState(session, t))))),
            applyResults !== null ? h('div', null, h('h3', { className: 'pmcp-caption' }, t('applyResults')),
              h('p', { className: 'pmcp-caption', role: 'status', 'aria-live': 'polite' }, applyOutcomeSummary(applyResults, t)),
              h('ul', { className: 'pmcp-list' }, applyResults.map((result, index) => h('li', { className: 'pmcp-row', key: `${result.sessionId || ''}:${index}` },
                h('code', { className: 'pmcp-path' }, result.sessionId || t('noSessions')), h('span', { className: 'pmcp-badge' }, translatedState(result, t)))))) : null) : null,
          snapshot.connections?.length || snapshot.trusted ? h('section', { className: 'pmcp-card' }, h('h2', null, t('connections')),
            h('p', { className: 'pmcp-caption' }, t('connectionHint')),
            watchError ? h('p', { className: 'pmcp-note', role: 'status' }, t('watchFailed')) : null,
            snapshot.connections?.length ? h('ul', { className: 'pmcp-list' }, snapshot.connections.map((connection, index) => {
              const details = connectionToolDetails(connection);
              const visibility = visibilityKey(connection.visibility);
              return h('li', { className: 'pmcp-row', key: `${connection.sessionId || ''}:${connection.serverName}:${index}` },
                h('div', { className: 'pmcp-server' }, h('strong', null, connection.serverName),
                  connection.sessionId ? h('code', { className: 'pmcp-path' }, connection.sessionId) : null,
                  h('div', { className: 'pmcp-server-meta' }, h('span', { className: 'pmcp-badge' }, translatedState(connection, t)),
                    h('span', { className: 'pmcp-caption' }, t('connectedTools', { count: details.toolCount })),
                    h('span', { className: 'pmcp-caption' }, t(visibility))),
                  details.tools.length ? h('ul', { className: 'pmcp-tool-list', 'aria-label': t('connectedTools', { count: details.toolCount }) },
                    details.tools.map(name => h('li', { key: name }, h('code', null, name))),
                    details.more ? h('li', { className: 'pmcp-caption' }, t('moreTools', { count: details.more })) : null) : null));
            })) : h('p', { className: 'pmcp-note', role: 'status' }, t('noConnections'))) : null) : null));
    }

    return {
      inject: ['slots', 'locale', 'layout', 'contextMenus', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'project-mcp: client dictionaries');
        const t = ctx.locale.bind(NS);
        const routeListeners = new Set();
        let workspaceRoute = { workspaceId: undefined };
        const route = { getSnapshot: () => workspaceRoute, subscribe: listener => { routeListeners.add(listener); return () => routeListeners.delete(listener); } };
        const api = createApi(ctx.connection, t);
        const back = () => ctx.layout.selectPanel(null);
        function WorkspacePage(props) {
          // Drafts never leave this mounted workspace panel.
          const drafts = useRef(new Map());
          const selected = useSyncExternalStore(route.subscribe, route.getSnapshot, route.getSnapshot);
          const clientSessions = props.useSessions(state => state.byId);
          const currentSession = mainViewSession(clientSessions);
          return h(Manager, { ...props, key: selected.workspaceId || 'empty', workspaceId: selected.workspaceId, drafts: drafts.current,
            currentSessionId: currentSession?.id, clientSessions, api, back });
        }
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: WORKSPACE_PANEL, locale: NS }, WorkspacePage));
        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({ name: 'contextMenu.icon', key: 'project-mcp.manage' }, McpIcon));
        ctx.effect(() => ctx.contextMenus.register({
          id: 'project-mcp.workspace', target: 'workspace', order: 350,
          observe: () => [ctx.locale],
          resolve: target => [{ id: 'manage-mcp', label: t('workspaceMenu'), icon: { key: 'project-mcp.manage' }, run: () => {
            workspaceRoute = { workspaceId: target.workspaceId };
            for (const listener of routeListeners) listener();
            ctx.layout.selectPanel(WORKSPACE_PANEL);
          } }],
        }), 'project-mcp: workspace menu');
        ctx.effect(() => () => routeListeners.clear(), 'project-mcp: route listeners');
      },
    };
  },
});
