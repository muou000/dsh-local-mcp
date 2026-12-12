window.__ModuleLoader__.load({
  id: '@muou000/dsh-local-mcp',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } = React;
    const NS = 'projectMcp';
    const GLOBAL_PANEL = 'project-mcp-global';
    const WORKSPACE_PANEL = 'project-mcp-workspace';
    const dictionaries = {
      "en": {
        "nav": "MCP",
        "workspaceMenu": "Manage MCP",
        "globalTitle": "Global MCP",
        "workspaceTitle": "Workspace MCP",
        "globalDescription": "Manage MCP servers shared by all workspaces.",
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
        "globalSource": "Global configuration",
        "trusted": "Trusted",
        "untrusted": "Not trusted",
        "trust": "Trust this workspace",
        "revokeTrust": "Remove trust",
        "confirmTrust": "Trust workspace",
        "trustDescription": "Trust allows MCP commands declared in this workspace to run on the Host and permits its configured server connections. Only trust a workspace you control.",
        "untrustedDescription": "Configuration can be edited now. Project servers will load only after you explicitly trust this workspace.",
        "newSession": "Saving or granting trust loads servers in blank sessions without project connections. For other sessions, start a new one or restart the Host and resume.",
        "noConnections": "Trusted, but no active connections. Refresh to check again or start a new session.",
        "connectedTools": "Connected · {count} tools",
        "trustRemoved": "Trust was removed and active project connections for this root were stopped.",
        "localTrustHint": "Create a local server configuration before trusting this workspace. Trust applies only to this workspace root and does not authorize the parent configuration shown below.",
        "readOnly": "This workspace cannot be edited from this Host.",
        "emptyTitle": "No workspace MCP servers yet",
        "emptyDescription": "Add a server to create this workspace’s MCP configuration.",
        "globalEmptyTitle": "No global MCP servers yet",
        "globalEmptyDescription": "Add a server to make it available across workspaces.",
        "inheritedTitle": "Inherited project configuration",
        "inheritedDescription": "This workspace currently inherits the configuration below. Creating a workspace file replaces this inherited set; it does not merge the two files.",
        "registeredTitle": "Plugin-managed servers",
        "registeredDescription": "These servers belong to other plugins and are read-only here.",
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
        "globalConflict": "This name is already used by a global or inherited MCP server. Choose another name.",
        "requiredCommand": "Enter the command used to start this server.",
        "requiredUrl": "Enter an absolute HTTP or HTTPS server URL.",
        "invalidJson": "{field} must contain valid JSON.",
        "invalidArgs": "Arguments must be a JSON array of strings.",
        "invalidMap": "{field} must be a JSON object whose values are strings.",
        "requestFailed": "Could not complete this operation. Refresh the page and try again.",
        "saved": "Configuration saved.",
        "removed": "Server deleted.",
        "enableSaved": "Server setting saved.",
        "trustSaved": "Workspace trusted.",
        "noWorkspace": "Choose Manage MCP from a workspace’s menu.",
        "connections": "Current connections",
        "connectionHint": "Refresh to update connection status.",
        "stateConnected": "Connected",
        "stateConnecting": "Connecting",
        "stateReconnecting": "Reconnecting",
        "stateFailed": "Failed",
        "stateWaiting": "Waiting for credentials",
        "stateClosed": "Disconnected",
        "stateIdle": "No active connection",
        "readonlyServer": "Read-only",
        "localServers": "Workspace servers",
        "globalServers": "Global servers",
        "localNotCreated": "The workspace configuration file has not been created.",
        "configurationError": "Configuration could not be loaded.",
        "inheritedOnly": "Inherited",
        "inheritedGlobalHint": "Inherited global servers may be edited or disabled, but cannot be renamed or deleted.",
        "runningCount": "{connected} of {count} sessions connected",
        "draftConflict": "This server changed or was removed. Your draft is still here, but cannot overwrite the latest configuration.",
        "reloadServer": "Discard draft and load latest",
        "conflict": "The configuration changed. Refresh to check the latest version."
      },
      "zh": {
        "nav": "MCP",
        "workspaceMenu": "MCP 管理",
        "globalTitle": "全局 MCP",
        "workspaceTitle": "工作区 MCP",
        "globalDescription": "管理所有工作区共享的 MCP 服务器。",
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
        "globalSource": "全局配置",
        "trusted": "已信任",
        "untrusted": "尚未信任",
        "trust": "信任此工作区",
        "revokeTrust": "取消信任",
        "confirmTrust": "确认信任工作区",
        "trustDescription": "信任后，此工作区声明的 MCP 命令可在 Host 上运行，并允许连接配置中的服务器。请仅信任你了解和控制的工作区。",
        "untrustedDescription": "现在可以编辑配置。只有确认信任后，才会加载工作区服务器。",
        "newSession": "保存配置或确认信任后，尚无项目连接的空白会话会加载已信任的服务。其他会话请新建，或重启 Host 后恢复。",
        "noConnections": "已信任，当前没有活动连接。请刷新查看状态，或新建会话。",
        "connectedTools": "已连接 · {count} 个工具",
        "trustRemoved": "已取消信任，并关闭此配置根目录的现有项目连接。",
        "localTrustHint": "请先为本工作区创建服务器配置，再确认信任。信任只适用于此工作区根目录，不会授权下方显示的父目录配置。",
        "readOnly": "当前 Host 无法编辑此工作区配置。",
        "emptyTitle": "尚未配置工作区 MCP",
        "emptyDescription": "添加一个服务器，即可创建此工作区的 MCP 配置。",
        "globalEmptyTitle": "尚未配置全局 MCP",
        "globalEmptyDescription": "添加一个服务器，供各工作区共同使用。",
        "inheritedTitle": "继承的项目配置",
        "inheritedDescription": "此工作区当前继承下面的配置。创建本工作区配置后会替代这组继承配置，两个文件不会自动合并。",
        "registeredTitle": "插件管理的服务器",
        "registeredDescription": "这些服务器属于其他插件，在此处仅供查看。",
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
        "globalConflict": "全局或继承的 MCP 服务已使用此名称，请更换名称。",
        "requiredCommand": "请填写用于启动此服务器的命令。",
        "requiredUrl": "请填写绝对 HTTP 或 HTTPS 服务器地址。",
        "invalidJson": "{field} 必须是有效 JSON。",
        "invalidArgs": "启动参数必须是由字符串组成的 JSON 数组。",
        "invalidMap": "{field} 必须是值均为字符串的 JSON 对象。",
        "requestFailed": "未能完成此操作，请刷新后重试。",
        "saved": "配置已保存。",
        "removed": "服务器配置已删除。",
        "enableSaved": "服务器设置已保存。",
        "trustSaved": "已信任此工作区。",
        "noWorkspace": "请从工作区菜单中选择「MCP 管理」。",
        "connections": "当前连接",
        "connectionHint": "点击刷新可更新连接状态。",
        "stateConnected": "已连接",
        "stateConnecting": "连接中",
        "stateReconnecting": "正在重连",
        "stateFailed": "连接失败",
        "stateWaiting": "等待凭据",
        "stateClosed": "未连接",
        "stateIdle": "暂无活动连接",
        "readonlyServer": "只读",
        "localServers": "工作区服务器",
        "globalServers": "全局服务器",
        "localNotCreated": "尚未创建工作区配置文件。",
        "configurationError": "无法读取配置。",
        "inheritedOnly": "继承",
        "inheritedGlobalHint": "继承的全局服务可以编辑或停用，但不能改名或删除。",
        "runningCount": "已连接 {connected}/{count} 个会话",
        "draftConflict": "此服务已被修改或删除。草稿已保留，不能直接覆盖最新配置。",
        "reloadServer": "放弃草稿并载入最新配置",
        "conflict": "配置已更改，请刷新以核对最新版本。"
      }
    };

    const CSS = `
.pmcp-page{container-type:inline-size;box-sizing:border-box;height:100%;overflow:auto;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);padding:28px clamp(20px,4vw,48px) 48px;padding-top:calc(28px + var(--dsh-frame-top-clearance,0px));font-size:14px;line-height:1.5}
.pmcp-body{max-width:960px;margin:0 auto}.pmcp-head{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;flex-wrap:wrap;margin-bottom:28px;padding-inline-start:var(--dsh-frame-leading-clearance,0px)}
.pmcp-title{display:flex;gap:10px;align-items:center;margin:10px 0 4px;font-size:24px;font-weight:600;letter-spacing:0}.pmcp-desc,.pmcp-muted{color:var(--dsw-alias-label-secondary);margin:0}.pmcp-caption{font-size:12px;color:var(--dsw-alias-label-caption)}
.pmcp-toolbar,.pmcp-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.pmcp-toolbar{padding-top:12px}.pmcp-btn{font:inherit;line-height:20px;min-height:32px;padding:5px 12px;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.pmcp-btn:disabled{opacity:.45;cursor:default}.pmcp-btn[data-primary]{background:var(--dsw-alias-button-primary-fill);border-color:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}.pmcp-btn[data-danger]{color:var(--dsw-alias-state-error-primary)}
.pmcp-btn:focus-visible,.pmcp-field input:focus-visible,.pmcp-field select:focus-visible,.pmcp-field textarea:focus-visible,.pmcp-switch input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.pmcp-back{border:0;background:none;padding:0;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer}
.pmcp-card{padding:18px 20px;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);margin-bottom:20px}.pmcp-card h2{font-size:15px;line-height:22px;margin:0 0 12px;font-weight:600}.pmcp-summary{display:flex;gap:20px;justify-content:space-between;align-items:flex-start}.pmcp-path{display:block;font-family:monospace;font-size:12px;overflow-wrap:anywhere;margin-top:5px;color:var(--dsw-alias-label-secondary)}
.pmcp-badge{display:inline-flex;align-items:center;border-radius:5px;padding:2px 7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}.pmcp-badge[data-trusted]{color:var(--dsw-alias-state-success-primary)}.pmcp-badge[data-warning]{color:var(--dsw-alias-state-warn-primary)}
.pmcp-note{padding:12px 14px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:13px;margin:12px 0 0}.pmcp-notice{margin-bottom:18px}.pmcp-error{color:var(--dsw-alias-state-error-primary);white-space:pre-wrap;overflow-wrap:anywhere}.pmcp-notice[data-success]{color:var(--dsw-alias-state-success-primary)}
.pmcp-list{list-style:none;padding:0;margin:0}.pmcp-row{display:flex;gap:16px;align-items:center;justify-content:space-between;padding:15px 0;border-bottom:1px solid var(--dsw-alias-border-l3)}.pmcp-row:last-child{border-bottom:0}.pmcp-server{min-width:0;flex:1}.pmcp-server-name{font-size:14px;font-weight:600;overflow-wrap:anywhere}.pmcp-server-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:5px}.pmcp-endpoint{max-width:420px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--dsw-alias-label-caption)}
.pmcp-switch{display:inline-flex;align-items:center;gap:7px;font-size:12px;cursor:pointer}.pmcp-switch input{appearance:none;position:relative;box-sizing:border-box;width:28px;height:16px;margin:0;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-3);cursor:pointer}.pmcp-switch input::before{content:'';position:absolute;width:10px;height:10px;left:2px;top:2px;border-radius:50%;background:var(--dsw-alias-label-secondary)}.pmcp-switch input:checked{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}.pmcp-switch input:checked::before{left:14px;background:var(--dsw-alias-label-primary-foreground)}.pmcp-switch input:disabled{opacity:.45;cursor:default}.pmcp-empty{text-align:center;padding:32px 16px}.pmcp-empty strong{display:block;font-size:15px;font-weight:600;margin-bottom:6px}.pmcp-empty .pmcp-btn{margin-top:18px}
.pmcp-form{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px}.pmcp-field{display:flex;min-width:0;flex-direction:column;gap:6px;font-size:13px}.pmcp-field[data-full]{grid-column:1/-1}.pmcp-field input,.pmcp-field select,.pmcp-field textarea{box-sizing:border-box;width:100%;border:1px solid var(--dsw-alias-border-l3);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;padding:8px 10px;min-height:36px}.pmcp-field textarea{font-family:monospace;line-height:1.5;resize:vertical;min-height:84px}.pmcp-form-end{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;align-items:center;padding-top:4px}.pmcp-form-note{grid-column:1/-1;margin:0;font-size:12px;color:var(--dsw-alias-label-secondary)}.pmcp-confirm{border-color:var(--dsw-alias-state-warn-tertiary)}.pmcp-confirm .pmcp-actions{margin-top:14px}.pmcp-form-note.pmcp-error{color:var(--dsw-alias-state-error-primary)}
@media(hover:hover){.pmcp-btn:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover)}.pmcp-btn[data-primary]:not(:disabled):hover{background:var(--dsw-alias-button-primary-hover)}.pmcp-btn[data-danger]:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover-danger)}.pmcp-back:hover{color:var(--dsw-alias-label-primary)}}
@container (max-width:640px){.pmcp-head{margin-bottom:20px}.pmcp-title{font-size:21px}.pmcp-row,.pmcp-summary{align-items:flex-start;flex-direction:column;gap:12px}.pmcp-row>.pmcp-actions{width:100%;justify-content:flex-end}.pmcp-form{grid-template-columns:minmax(0,1fr)}.pmcp-field{grid-column:1/-1}.pmcp-card{padding:16px}.pmcp-server,.pmcp-summary>div,.pmcp-row>div{max-width:100%}.pmcp-btn{max-width:100%;white-space:normal;overflow-wrap:anywhere}}
@media(pointer:coarse){.pmcp-field input,.pmcp-field select,.pmcp-field textarea{font-size:16px}.pmcp-btn{min-height:36px}}
`;

    function McpIcon({ size = 18 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M8 3v5m8-5v5M5 8h14v2a7 7 0 0 1-7 7v4M5 8v2a7 7 0 0 0 7 7' }));
    }

    function translatedState(value, t) {
      const state = typeof value === 'string' ? value : value?.state;
      if (state === 'connected' && Number.isInteger(value?.toolCount)) return t('connectedTools', { count: value.toolCount });
      const keys = { connected: 'stateConnected', connecting: 'stateConnecting', reconnecting: 'stateReconnecting', failed: 'stateFailed', 'waiting-credentials': 'stateWaiting', closing: 'stateClosed', closed: 'stateClosed', disconnected: 'stateClosed', stopped: 'stateClosed' };
      return t(keys[state] || 'stateIdle');
    }

    function serverDraft(row, revision) {
      const config = row?.config || {};
      return { originalName: row?.name, nameLocked: row?.inherited === true, revision, name: row?.name || '', transport: config.transport || (config.url || config.headers ? 'streamable-http' : 'stdio'), enabled: config.enabled !== false,
        command: config.command || '', args: JSON.stringify(config.args || [], null, 2), env: JSON.stringify(config.env || {}, null, 2),
        cwd: config.cwd || '', url: config.url || '', headers: JSON.stringify(config.headers || {}, null, 2), original: config };
    }

    function draftChanged(draft, snapshot) {
      if (!draft?.originalName || draft.revision === snapshot.revision) return false;
      const row = snapshot.servers.find(item => item.name === draft.originalName);
      return !row || draft.nameLocked !== !!row.inherited || JSON.stringify(row.config) !== JSON.stringify(draft.original);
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

    function buildServer(draft, snapshot, global, t) {
      const name = draft.name.trim();
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(name)) throw new Error(t('invalidName'));
      if (snapshot.servers.some(row => row.name === name && row.name !== draft.originalName) || snapshot.registered?.some(row => row.name === name)) throw new Error(t('duplicateName'));
      if (!global && snapshot.globalNames?.includes(name)) throw new Error(t('globalConflict'));
      const config = { ...draft.original, transport: draft.transport, enabled: draft.enabled };
      if (draft.transport === 'stdio') {
        delete config.url; delete config.headers;
        if ((draft.enabled || global) && !draft.command.trim()) throw new Error(t('requiredCommand'));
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
        } else if (draft.enabled || global) throw new Error(t('requiredUrl')); else delete config.url;
        config.headers = parseMap(draft, 'headers', t);
      }
      return { name, config };
    }

    function Editor({ draft, setDraft, global, busy, loading, error, stale, onReload, onSave, onCancel, t }) {
      const id = useId();
      const firstInput = useRef(null);
      useEffect(() => { firstInput.current?.focus(); }, []);
      const change = key => event => setDraft(previous => ({ ...previous, [key]: event.target.value }));
      const field = (key, { full = false, area = false, placeholder } = {}) => {
        const control = area ? 'textarea' : 'input';
        return h('label', { className: 'pmcp-field', 'data-full': full || undefined, htmlFor: `${id}-${key}` },
          h('span', null, t(key)), h(control, { id: `${id}-${key}`, value: draft[key], onChange: change(key), disabled: busy || (key === 'name' && draft.nameLocked), rows: area ? 3 : undefined,
            spellCheck: false, autoComplete: 'off', placeholder, ref: key === 'name' && !draft.nameLocked ? firstInput : undefined }));
      };
      return h('section', { className: 'pmcp-card', 'aria-label': t(draft.originalName ? 'editEditor' : 'newEditor', { name: draft.originalName }) },
        h('h2', null, t(draft.originalName ? 'editEditor' : 'newEditor', { name: draft.originalName })),
        draft.nameLocked ? h('p', { className: 'pmcp-note' }, t('inheritedGlobalHint')) : null,
        h('form', { className: 'pmcp-form', onSubmit: event => { event.preventDefault(); onSave(); } },
          field('name', { placeholder: t('nameExample') }),
          h('label', { className: 'pmcp-field', htmlFor: `${id}-transport` }, h('span', null, t('transport')),
            h('select', { id: `${id}-transport`, ref: draft.nameLocked ? firstInput : undefined, value: draft.transport, disabled: busy, onChange: change('transport') },
              h('option', { value: 'stdio' }, t('stdio')), h('option', { value: 'streamable-http' }, t('http')))),
          draft.transport === 'stdio'
            ? h(React.Fragment, null, field('command', { full: true, placeholder: t('commandExample') }), field('args', { full: true, area: true }),
              h('p', { className: 'pmcp-form-note' }, t('argsHint')), field('cwd', { full: true, placeholder: global ? undefined : t('cwdPlaceholder') }), field('env', { full: true, area: true }))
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

    function ServerRows({ rows, snapshot, readonly, busy, onEdit, onDelete, onToggle, t }) {
      const byServer = Map.groupBy(snapshot.connections || [], connection => connection.serverName);
      return h('ul', { className: 'pmcp-list' }, rows.map(row => {
        const config = row.config || {};
        const connections = byServer.get(row.name) || [];
        const status = connections.length > 1
          ? t('runningCount', { connected: connections.filter(item => item.state === 'connected').length, count: connections.length })
          : translatedState(row.status || connections[0], t);
        // Avoid displaying query-string credentials or process arguments in the list.
        let endpoint = config.transport === 'stdio' ? config.command : undefined;
        if (config.url) { try { const parsed = new URL(config.url); endpoint = `${parsed.protocol}//${parsed.host}${parsed.pathname}`; } catch { endpoint = undefined; } }
        return h('li', { key: row.name, className: 'pmcp-row' },
          h('div', { className: 'pmcp-server' },
            h('span', { className: 'pmcp-server-name' }, row.name),
            h('div', { className: 'pmcp-server-meta' },
              h('span', { className: 'pmcp-badge' }, config.transport || 'MCP'),
              readonly ? h('span', { className: 'pmcp-badge' }, t('readonlyServer')) : null,
              row.inherited ? h('span', { className: 'pmcp-badge' }, t('inheritedOnly')) : null,
              h('span', { className: 'pmcp-caption' }, config.enabled === false ? t('disabled') : status)),
            endpoint ? h('div', { className: 'pmcp-endpoint', title: endpoint }, endpoint) : null),
          readonly ? null : h('div', { className: 'pmcp-actions' },
            h('label', { className: 'pmcp-switch' }, h('input', { type: 'checkbox', role: 'switch', 'aria-checked': config.enabled !== false, checked: config.enabled !== false, disabled: busy,
              'aria-label': `${t(config.enabled === false ? 'enable' : 'disable')} ${row.name}`, onChange: event => onToggle(row, event.target.checked) })),
            h('button', { type: 'button', className: 'pmcp-btn', disabled: busy, onClick: () => onEdit(row) }, t('edit')),
            h('button', { type: 'button', className: 'pmcp-btn', 'data-danger': true, disabled: busy || row.deletable === false, title: row.deletable === false ? t('inheritedGlobalHint') : undefined, onClick: () => onDelete(row) }, t('remove'))));
      }));
    }

    function Manager({ global = false, workspaceId, drafts, api, back, t }) {
      const [snapshot, setSnapshot] = useState(null);
      const [loading, setLoading] = useState(true);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [notice, setNotice] = useState('');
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
      const busyRef = useRef(false);
      const sequence = useRef(0);
      const context = global ? { scope: 'global' } : { workspaceId };
      const load = useCallback(async () => {
        pending.current?.abort(); const controller = new AbortController(); pending.current = controller;
        const request = ++sequence.current; setLoading(true); setError(''); setNotice(''); setConfirmation(null);
        try {
          const value = await api(global ? 'getGlobal' : 'getWorkspace', global ? {} : { workspaceId }, controller.signal);
          if (active.current && request === sequence.current && !controller.signal.aborted) setSnapshot(value);
        } catch (reason) { if (active.current && !controller.signal.aborted) setError(reason?.message || t('configurationError')); }
        finally { if (active.current && request === sequence.current) setLoading(false); }
      }, [api, global, workspaceId, t]);
      useEffect(() => {
        active.current = true;
        if (global || workspaceId) void load(); else setLoading(false);
        return () => { active.current = false; pending.current?.abort(); sequence.current++; };
      }, [load, global, workspaceId]);
      const mutate = async (method, payload, success) => {
        if (busyRef.current || loading) return;
        pending.current?.abort(); sequence.current++; setLoading(false);
        busyRef.current = true; setBusy(true); setError(''); setNotice('');
        const controller = new AbortController(); pending.current = controller;
        try {
          const value = await api(method, { ...context, ...payload }, controller.signal);
          if (!active.current || controller.signal.aborted) return;
          setSnapshot(value); setDraft(null); setConfirmation(null); setNotice(t(success));
        } catch (reason) {
          if (active.current && !controller.signal.aborted) setError(reason?.code === 'project-mcp/conflict' ? t('conflict') : reason?.message || t('requestFailed'));
        }
        finally { busyRef.current = false; if (active.current) setBusy(false); }
      };
      const edit = row => { setConfirmation(null); setError(''); setNotice(''); setDraft(serverDraft(row, snapshot.revision)); };
      const stale = !!snapshot && draftChanged(draft, snapshot);
      const latest = stale && snapshot.servers.find(row => row.name === draft.originalName);
      const save = () => {
        if (stale || loading) return;
        try {
          const server = buildServer(draft, snapshot, global, t);
          void mutate('upsertServer', { ...server, revision: snapshot.revision, ...(draft.originalName ? { originalName: draft.originalName } : {}) }, 'saved');
        } catch (reason) { setError(reason.message); }
      };
      const writable = snapshot?.writable !== false;
      const locked = loading || busy || !!draft || !!confirmation;
      return h('section', { className: 'pmcp-page', 'aria-label': t(global ? 'globalTitle' : 'workspaceTitle') }, h('style', null, CSS), h('div', { className: 'pmcp-body' },
        h('header', { className: 'pmcp-head' },
          h('div', null, h('button', { type: 'button', className: 'pmcp-back', onClick: back }, `← ${t('back')}`),
            h('h1', { className: 'pmcp-title' }, h(McpIcon, { size: 24 }), t(global ? 'globalTitle' : 'workspaceTitle')),
            h('p', { className: 'pmcp-desc' }, global ? t('globalDescription') : snapshot?.workspaceName || t('workspaceDescription'))),
          h('div', { className: 'pmcp-toolbar' },
            h('button', { type: 'button', className: 'pmcp-btn', disabled: loading || busy, onClick: () => { void load(); } }, t('refresh')),
            h('button', { type: 'button', className: 'pmcp-btn', 'data-primary': true, disabled: !snapshot || !writable || locked, onClick: () => edit(null) }, `+ ${t('add')}`))),
        error && (!draft || !snapshot) ? h('div', { className: 'pmcp-card pmcp-error pmcp-notice', role: 'alert' }, error,
          !snapshot ? h('div', { className: 'pmcp-actions' }, h('button', { type: 'button', className: 'pmcp-btn', disabled: loading, onClick: () => { void load(); } }, t('retry'))) : null) : null,
        notice ? h('div', { className: 'pmcp-notice', role: 'status', 'data-success': true }, notice) : null,
        loading || busy ? h('p', { role: 'status', className: 'pmcp-muted' }, t(loading ? 'loading' : 'saving')) : null,
        !global && !workspaceId ? h('p', { className: 'pmcp-muted' }, t('noWorkspace')) : null,
        snapshot ? h(React.Fragment, null,
          h('section', { className: 'pmcp-card' },
            h('div', { className: 'pmcp-summary' }, h('div', null,
              h('div', { className: 'pmcp-caption' }, t('configuration')),
              h('strong', null, t(global ? 'globalSource' : 'workspaceFile')),
              snapshot.path ? h('code', { className: 'pmcp-path' }, snapshot.path) : null,
              !global && !snapshot.exists ? h('p', { className: 'pmcp-caption' }, t('localNotCreated')) : null),
              !global && (snapshot.exists || snapshot.trusted) ? h('div', { className: 'pmcp-actions' }, h('span', { className: 'pmcp-badge', 'data-trusted': snapshot.trusted || undefined, 'data-warning': !snapshot.trusted || undefined }, t(snapshot.trusted ? 'trusted' : 'untrusted')),
                h('button', { type: 'button', className: 'pmcp-btn', disabled: locked || !writable, onClick: () => {
                  if (snapshot.trusted) void mutate('setTrusted', { trusted: false }, 'trustRemoved');
                  else { setConfirmation({ kind: 'trust' }); setError(''); setNotice(''); }
                } }, t(snapshot.trusted ? 'revokeTrust' : 'trust'))) : null),
            !writable ? h('p', { className: 'pmcp-note' }, t('readOnly')) : null,
            !global && !snapshot.trusted && snapshot.inherited ? h('p', { className: 'pmcp-note' }, t('localTrustHint')) : null,
            !global && !snapshot.trusted ? h('p', { className: 'pmcp-note' }, t('untrustedDescription')) : null,
            !global && snapshot.trusted && !snapshot.connections?.length && snapshot.servers?.some(row => row.config.enabled !== false)
              ? h('p', { className: 'pmcp-note', role: 'status' }, t('noConnections')) : null,
            !global ? h('p', { className: 'pmcp-note' }, t('newSession')) : null),
          confirmation ? h('section', { className: 'pmcp-card pmcp-confirm', ref: confirmationRef, tabIndex: -1, role: 'alert', 'aria-live': 'polite' },
            h('h2', null, t(confirmation.kind === 'trust' ? 'confirmTrust' : 'deleteTitle', { name: confirmation.row?.name })),
            h('p', { className: 'pmcp-muted' }, t(confirmation.kind === 'trust' ? 'trustDescription' : 'deleteDescription')),
            h('div', { className: 'pmcp-actions' }, h('button', { type: 'button', className: 'pmcp-btn', disabled: busy, onClick: () => setConfirmation(null) }, t('cancel')),
              h('button', { type: 'button', className: 'pmcp-btn', 'data-primary': confirmation.kind === 'trust' || undefined, 'data-danger': confirmation.kind === 'delete' || undefined, disabled: busy, onClick: () => {
                if (confirmation.kind === 'trust') void mutate('setTrusted', { trusted: true }, 'trustSaved');
                else void mutate('removeServer', { revision: confirmation.revision, name: confirmation.row.name }, 'removed');
              } }, t(confirmation.kind === 'trust' ? 'confirmTrust' : 'deleteConfirm')))) : null,
          draft ? h(Editor, { draft, setDraft, global, busy, loading, stale, error, onReload: latest ? () => edit(latest) : null,
            onSave: save, onCancel: () => { setDraft(null); setError(''); }, t }) : null,
          h('section', { className: 'pmcp-card' }, h('h2', null, t(global ? 'globalServers' : 'localServers')),
            snapshot.servers?.length
              ? h(ServerRows, { rows: snapshot.servers, snapshot, readonly: !writable, busy: locked, t, onEdit: edit,
                onDelete: row => { setConfirmation({ kind: 'delete', row, revision: snapshot.revision }); setError(''); setNotice(''); },
                onToggle: (row, enabled) => { void mutate('setEnabled', { revision: snapshot.revision, name: row.name, enabled }, 'enableSaved'); } })
              : h('div', { className: 'pmcp-empty' }, h('strong', null, t(global ? 'globalEmptyTitle' : 'emptyTitle')),
                h('p', { className: 'pmcp-muted' }, t(global ? 'globalEmptyDescription' : 'emptyDescription')),
                h('button', { type: 'button', className: 'pmcp-btn', disabled: !writable || locked, onClick: () => edit(null) }, `+ ${t('add')}`))),
          snapshot.inherited ? h('section', { className: 'pmcp-card' }, h('h2', null, t('inheritedTitle')),
            h('p', { className: 'pmcp-muted' }, t('inheritedDescription')), h('code', { className: 'pmcp-path' }, snapshot.inherited.path),
            h(ServerRows, { rows: snapshot.inherited.servers || [], snapshot, readonly: true, t })) : null,
          snapshot.registered?.length ? h('section', { className: 'pmcp-card' }, h('h2', null, t('registeredTitle')),
            h('p', { className: 'pmcp-muted' }, t('registeredDescription')), h(ServerRows, { rows: snapshot.registered, snapshot, readonly: true, t })) : null,
          snapshot.connections?.length ? h('section', { className: 'pmcp-card' }, h('h2', null, t('connections')),
            h('p', { className: 'pmcp-caption' }, t('connectionHint')),
            h('ul', { className: 'pmcp-list' }, snapshot.connections.map((connection, index) => h('li', { className: 'pmcp-row', key: `${connection.sessionId || ''}:${connection.serverName}:${index}` },
              h('div', null, h('strong', null, connection.serverName), connection.sessionId ? h('code', { className: 'pmcp-path' }, connection.sessionId) : null),
              h('span', { className: 'pmcp-badge' }, translatedState(connection, t)))))) : null) : null));
    }

    return {
      inject: ['slots', 'locale', 'layout', 'contextMenus', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'project-mcp: client dictionaries');
        const t = ctx.locale.bind(NS);
        const routeListeners = new Set();
        let workspaceRoute = { workspaceId: undefined };
        const route = { getSnapshot: () => workspaceRoute, subscribe: listener => { routeListeners.add(listener); return () => routeListeners.delete(listener); } };
        const api = async (method, payload, signal) => {
          const result = await ctx.connection.rpc.call('/api', `dsh-local-mcp/manage/${method}`, payload, signal);
          if (!result?.ok) {
            const error = new Error(result?.error?.message || t('requestFailed'));
            error.code = result?.error?.code;
            throw error;
          }
          return result.value;
        };
        const back = () => ctx.layout.selectPanel(null);
        function GlobalPage(props) { return h(Manager, { ...props, global: true, api, back }); }
        function WorkspacePage(props) {
          // Drafts never leave this mounted workspace panel.
          const drafts = useRef(new Map());
          const selected = useSyncExternalStore(route.subscribe, route.getSnapshot, route.getSnapshot);
          return h(Manager, { ...props, key: selected.workspaceId || 'empty', workspaceId: selected.workspaceId, drafts: drafts.current, api, back });
        }
        ctx.slots.inject('main', function* () {
          yield ctx.slots.register({ name: 'main', key: GLOBAL_PANEL, locale: NS }, GlobalPage);
          yield ctx.slots.register({ name: 'main', key: WORKSPACE_PANEL, locale: NS }, WorkspacePage);
        });
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: GLOBAL_PANEL, order: 15, label: () => t('nav'), locale: NS }, McpIcon));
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
