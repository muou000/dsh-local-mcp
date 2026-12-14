# 项目 MCP（DSH Local MCP）

[GitHub](https://github.com/muou000/dsh-local-mcp) · [CI](https://github.com/muou000/dsh-local-mcp/actions/workflows/ci.yml) · [npm](https://www.npmjs.com/package/@muou000/dsh-local-mcp)

按工作区配置为每个 Agent 单独挂载 DSH MCP client，提供工作区 MCP 的可视化管理。全局 MCP 由 DSH 原生连接器管理。适配 **DSH 0.3.0-rc.1 及后续 0.3.x**，无需修改 DSH 核心。项目之间可复用服务名称，同时使用不同的命令、地址、环境变量和工作目录。

**0.5.1** 修复长任务期间的补挂载与重连。即使当前会话持续忙碌超过 5 分钟，已排队的请求仍会在会话空闲后执行。

**0.5.0** 支持已有会话补挂载、按会话重连、连接测试和实时工具清单。修复了空白会话从 PTC 切到标准模式后仍收到 CodeGraph 不可用提示的问题。`project_mcp_manage` 可自动识别当前工作区。

**0.4.0** 仅保留工作区 MCP 管理，移除侧栏全局入口和全局读写接口，已有全局配置不受影响。请从工作区菜单打开「MCP 管理」，单击「信任此工作区」即可授权。

**0.3.0** 适配 DSH 0.3 MCP client 的 `McpClientHost` 管理接口，保留初次握手取消、并发关闭、重新授权、多会话连接状态和配置冲突保护。

**0.3.1** 为每个 Agent 隔离 MCP Host 服务，避免多个会话互相阻塞；启动失败提示提供服务器名和脱敏连接状态，方便对照 Host MCP 诊断定位问题。管理视图遮蔽 URL fragment 中的凭据，配置发现拒绝 `.dsh` 或 `mcp.json` 符号链接。

## 图形化管理

在工作区的 **… → MCP 管理** 中添加服务并信任该工作区。如果安装或更新插件时 DSH 提示需要重启，请按提示完成重启。

- **工作区 MCP：** 在左侧工作区的 **…** 或右键菜单中点击 **MCP 管理**。管理页会显示所属工作区、配置文件位置、信任状态、服务列表和当前 Agent 的连接状态。新增、编辑、启停和删除均保存到该工作区的 `.dsh/mcp.json`。
- **项目信任：** 创建本地配置后，点击“信任此工作区”即可允许此项目声明的 MCP 在 Host 上运行。取消信任会立即停止该配置根目录的现有项目连接。信任和配置保存相互独立，新增服务不会自动授权项目。
- **生效时机**　加载插件、在面板保存已信任的工作区配置或授予信任后，已有会话可以补上缺少的项目连接。会话正在执行时，重连排队到空闲后执行。新工具在下一次模型步骤捕获工具清单时可见。
- **应用配置**　已有连接保留原有配置。编辑、停用或删除服务后，可应用到当前会话、选定会话或工作区全部存活会话。只有当主视图会话属于该工作区且可唯一识别时，当前会话快捷操作才可用。重连会重建目标会话的整组项目服务。刷新只读取配置和状态。
- **测试连接**　对已保存的单个服务进行临时握手和工具发现，随后关闭测试连接。即使服务已停用，只要配置完整也能测试。操作会在 Host 上运行命令或发起网络请求，因此只对已信任的本地配置开放。测试不注册工具，也不替换已有连接。

表单提供名称、连接方式、命令、参数、工作目录、服务器地址、环境变量和请求头。环境变量及请求头保持凭据引用，不需要展开秘密再保存。

在同一工作区管理面板内切换项目时，草稿按工作区暂存在内存中；关闭面板不会持久化。保存冲突后点击“刷新”：若只有其他服务发生变化，可继续保存；若当前服务已被修改或删除，会保留草稿并阻止覆盖。核对后可放弃草稿、载入最新配置，或取消编辑。刷新会关闭先前的删除确认。

若当前工作区继承父目录配置，管理页会以只读方式显示来源和服务。新增本地配置文件会替代这组继承配置，不修改父目录文件，也不会自动授权父目录。

管理界面只处理本机工作区。SSH 和 WSL 工作区显示不支持提示，不会向远程工作区的本机占位目录写入项目 MCP 配置。

## 安装与手动配置

在 DSH 的 **插件 → 添加插件** 中输入 `@muou000/dsh-local-mcp` 安装 npm 版本。本地开发时，在同一入口选择本仓库的绝对目录。

插件名称为“项目 MCP”，插件条目 ID 为 `local-project-mcp`。本地目录安装链接到源码；修改插件 JavaScript 后需要重启 Host 才能加载新的模块。

1. 在项目根目录创建 `.dsh/mcp.json`，示例见下文和 `examples/mcp.json`。
2. 打开 **设置 → 插件配置**，找到“项目 MCP”，在 **信任的项目根目录 / trustedRoots** 中添加配置文件所属项目根目录的**绝对路径**，例如 `D:\code\my-project`。配置值是路径字符串；只有在 JSON 中才需双写反斜杠。
3. 新建该项目的会话，或在管理面板中将配置应用到已有会话。新建会话在首轮请求前完成连接和工具发现。

`trustedRoots` 默认是空数组；不会因项目携带配置文件就启动进程或连接服务器。信任按 realpath 后的目录精确匹配：信任一个父目录不会自动信任所有子项目。配置根是实际包含 `.dsh/mcp.json` 的目录，不是会话当前的 `src` 子目录。MCP stdio 进程在 Host 上运行；信任项目即允许启动它声明的命令。

插件配置示例（通过 DSH 设置保存）：

```json
{
  "trustedRoots": ["D:\\code\\my-project"],
  "startupTimeoutMs": 30000,
  "toolCallTimeoutMs": 60000,
  "closeTimeoutMs": 5000
}
```

信任名单是实时设置，保存时不会重载管理界面。管理页取消信任会停止对应根目录的现有连接和探测。启动和调用超时等普通配置修改会重载插件。配置持久化统一通过 DSH ConfigEditor / Settings，插件不直接重写 profile 配置文件。

## 项目配置

```json
{
  "mcpServers": {
    "project-files": {
      "transport": "stdio",
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."],
      "cwd": ".",
      "env": {}
    },
    "project-api": {
      "transport": "streamable-http",
      "url": "https://mcp.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${credential:PROJECT_API_TOKEN}"
      },
      "enabled": false
    }
  }
}
```

`project-api` 默认禁用；实际使用前请设置真实地址、在 DSH 的凭据管理中保存 `PROJECT_API_TOKEN`，再启用。项目文件中应保留凭据引用。

| 字段 | 规则 |
| --- | --- |
| `mcpServers` | 必填对象；以服务名称为 key。名称为 1–32 个字母、数字、下划线或短横线 |
| `transport` | `stdio` 或 `streamable-http`；启用的服务必填 |
| `command` / `args` / `env` / `cwd` | 仅 stdio；command 必填，args 为字符串数组，env 为字符串对象 |
| `cwd` | 默认项目根；相对值以项目根解析。相对的 args 路径由服务器按 cwd 解释 |
| `url` / `headers` | 仅 streamable-http；url 为绝对 HTTP(S) 地址，headers 为字符串对象 |
| `enabled` | 默认 true；`false` 只禁用该项目条目，可单独写 `{ "enabled": false }` |

文件必须是最多 1 MiB 的 UTF-8 JSON；`.dsh` 必须是普通目录，`mcp.json` 必须是普通文件，符号链接会被拒绝。未知字段、跨 transport 字段和错误类型会导致整份项目配置拒绝加载。所有条目先校验，再挂载服务器；任一服务器最终启动失败，会回滚该 Agent 的全部项目连接。继承的服务继续由其原有配置管理。单条 disabled 配置跳过必填项及环境变量查找，但仍校验已提供字段。

`env` 和 `headers` 中支持两种引用：

- `${credential:NAME}`：交给 DSH MCP client 从凭据服务解析，沿用其诊断脱敏机制；建议用于 token 等秘密。
- `${env:NAME}`：从 **DSH Host 进程**环境读取，缺失时报错，空字符串有效。用于普通本机参数；配置解析错误不会回显值。环境值中的模板标记不会作为新的引用执行。

其他字段不接受模板。字段不会进行 shell 展开；stdio 使用命令和参数数组。`enabled: false` 只禁用当前工作区条目。

## 工作区与生命周期

- 以**各会话不可变的初始 `header.cwd`**为发现起点，向上寻找最近的 `.dsh/mcp.json`；遇到 `.git` 目录或 Git worktree 的 `.git` 文件即停止，仍检查仓库根的配置。
- 普通 `cd` 不会切换 MCP。手动修改磁盘文件后，在管理页刷新并重新连接目标会话。插件通过 `runMaintenance()` 在空闲时维护连接，期间新输入排队等候。关闭会话或撤销信任会取消相应的待处理工作。
- 每个 Agent 独立装配，包括子 Agent。子 Agent 按自己的 session header 初始目录发现配置。插件启动时也会检查 `ctx.agents.list()` 中的存量会话。
- 不同 Agent 可使用相同 `serverName`；同一项目的多个 Agent 分别持有连接。没有跨 Agent 连接池。
- 保留 DSH 原生全局和 preset 继承的 MCP。若项目条目与继承服务重名，整份项目配置拒绝加载并提示改名，包含禁用、未连接、失败或零工具的继承实例。未实现同名替换和局部屏蔽继承服务。请在原生全局与项目中始终使用不同名称，运行中也避免新增同名服务。
- 首次连接或工具发现失败时，如果内置 MCP client 已安排重连且 `startupTimeoutMs` 还有余量，插件会等待一次重试，不重启其他服务。缺少凭据、清理失败或超时不会另起重试。成功后的掉线重连仍由内置客户端负责。
- Agent 销毁或插件卸载均会停止项目连接，并清理工具、资源和服务器指令。
- 只接受已知的本机 `LocalFileSystem` provider 及其 sandbox 子类。SSH 和其他远程文件系统跳过，不会把远程路径误当成本机命令目录。

## 排查问题

工具名为 `mcp__服务名__工具名`。工作区连接按 Agent 隔离，不会被提升为 DSH 原生全局服务。

工作区管理页按会话显示连接状态、服务器工具数和当前可直接调用的工具名。服务端的工具数与模型能直接调用的工具数可能不同。仅提供资源的服务可以有 0 个工具。PTC 预设通过 `run_code` 提供 SDK 绑定，管理页不能根据直接调用清单推断全部绑定。

对于名为 `codegraph` 的项目服务，插件用当前步骤的工具声明生成提示。标准模式下若有 `mcp__codegraph__codegraph_explore`，模型会收到优先查询已索引源码的建议。PTC 下不因只有 `run_code` 就报告 CodeGraph 缺失。插件不再把创建时的临时判断写入会话历史。升级前已写入的旧消息仍在历史中，可请模型根据当前工具清单实际执行一次查询。

发现未信任、配置错误、名称冲突或启动失败时，检查 `[Project MCP]` 消息和 Host 日志。补齐凭据或修正配置后可在管理页重连。若旧进程清理失败或无法确认已关闭，请重启 Host 后再试。运行中的网络重连详情见内置 MCP client 的 Host 诊断。

没有配置文件或文件系统不属于本机 provider 时不加载。面板打开时自动跟踪连接状态，手动刷新可重新读取配置文件。

`project_mcp_manage` 默认使用当前工作区，也可传入 `workspaceId`。先用 `{"action":"read"}` 获取 `revision` 和 `sessions`。编辑、探测和重连都需要这个版本号。只读会话不能写配置、探测或重连，工作区写入权限限定在会话可写范围内。工具遮蔽环境变量、请求头值及 URL 中的凭据。只有用户可以在界面中信任工作区或取消信任。

```json
{"action":"probe","name":"codegraph","revision":"<revision>"}
```

```json
{"action":"reconnect","sessionId":"current","revision":"<revision>"}
```

`sessionId` 可传 `current` 或清单中的会话 ID。省略它会重连工作区所有存活会话。`queued` 表示已排队，待当前会话空闲后再读取连接状态确认结果。等待空闲没有固定时限。撤销信任、关闭会话或卸载插件会取消相应的等待。建立连接时才开始计算 `startupTimeoutMs`。

## 验证

安装开发依赖并运行：

```sh
npm ci
npm run check
npm test
```

普通推送和 PR 会在 Windows、Ubuntu 的 GitHub runner 上执行检查、测试和 npm tarball 验证。推送与包版本匹配的 `v*` 标签才会通过 OIDC 发布到 npm，详见[发布说明](https://github.com/muou000/dsh-local-mcp/blob/main/docs/PUBLISHING.md)。

在 DSH 的 Windows 会话终端中运行已安装版本的集成测试：

```powershell
./scripts/test-installed.ps1
./scripts/test-installed.ps1 -TestScript '../test/management-integration.mjs'
```

第一组测试使用真实 MCP client 验证连接、调用、PTC 转标准模式、同名服务隔离、cwd、资源与指令隔离、启动失败回滚和 Agent/插件清理。第二组测试使用真实 Connection 客户端与 Host 路由、Loader 和工具注册器，验证工作区 CRUD、探测、单个与批量重连、空闲排队、状态订阅、工具归属、权限和路由卸载。持久化操作使用隔离临时目录，不修改当前 profile。

脚本通过 `DSH_NODE_EXECUTABLE` 的 Electron Node 模式执行，从当前安装定位 DSH 组件，不调用 LLM。UI/UX 已经静态审查，主题 token 与已安装界面核对。没有浏览器控制工具时，实际菜单出现、面板操作、浅深色视觉和图标渲染仍须在运行界面确认。
