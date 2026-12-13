# 项目 MCP（DSH Local MCP）

[GitHub](https://github.com/muou000/dsh-local-mcp) · [CI](https://github.com/muou000/dsh-local-mcp/actions/workflows/ci.yml) · [npm](https://www.npmjs.com/package/@muou000/dsh-local-mcp)

按工作区配置为每个 Agent 单独挂载 DSH MCP client，支持全局和工作区的可视化 MCP 管理。适配 **DSH 0.3.0-rc.1 及后续 0.3.x**，无需修改 DSH 核心。项目之间可复用服务名称，同时使用不同的命令、地址、环境变量和工作目录。

**0.3.0** 适配 DSH 0.3 MCP client 的 `McpClientHost` 管理接口，保留初次握手取消、并发关闭、重新授权、多会话连接状态和配置冲突保护。

**0.3.1** 为每个 Agent 隔离 MCP Host 服务，避免多个会话互相阻塞；启动失败提示提供服务器名和脱敏连接状态，方便对照 Host MCP 诊断定位问题。管理视图遮蔽 URL fragment 中的凭据，配置发现拒绝 `.dsh` 或 `mcp.json` 符号链接。

## 图形化管理

安装更新后重启 DSH，让 Host 和界面加载新插件模块。

- **全局 MCP：** 点击左侧主导航中与“插件”“自动化任务”同一区域的 **MCP**，打开全局管理页。可以新增、编辑、启用、停用和删除用户配置的服务，并刷新连接状态。配置通过 DSH 原生 Settings 和 MCP manager 保存与应用，全局修改会触发原生连接重建。
- **工作区 MCP：** 在左侧工作区的 **…** 或右键菜单中点击 **MCP 管理**。管理页会显示所属工作区、配置文件位置、信任状态、服务列表和当前 Agent 的连接状态。新增、编辑、启停和删除均保存到该工作区的 `.dsh/mcp.json`。
- **项目信任：** 创建本地配置后，点击“信任此工作区”并确认，允许此项目声明的 MCP 在 Host 上运行。取消信任会立即停止该配置根目录的现有项目连接。信任和配置保存相互独立，新增服务不会自动授权项目。
- **生效时机：** 在管理页保存已信任的工作区配置或确认信任时，插件也会为该根目录下尚未开始对话、没有项目连接的空白 Agent 加载服务。已开始对话或已有项目连接的会话请新建，或重启 Host 后恢复。普通刷新只读取配置与状态，不重建连接。

表单提供名称、连接方式、命令、参数、工作目录、服务器地址、环境变量和请求头。环境变量及请求头保持凭据引用，不需要展开秘密再保存。

在同一工作区管理面板内切换项目时，草稿按工作区暂存在内存中；关闭面板不会持久化。保存冲突后点击“刷新”：若只有其他服务发生变化，可继续保存；若当前服务已被修改或删除，会保留草稿并阻止覆盖。核对后可放弃草稿、载入最新配置，或取消编辑。刷新会关闭先前的删除或信任确认。

插件注册的全局服务只读，由其所属插件管理。来自继承配置的全局服务可以编辑或停用，但不能在此改名或删除。若当前工作区继承父目录配置，会单独显示只读来源；新增本地文件会替代这组继承配置，不修改父目录文件，也不会自动授权父目录。

管理界面只处理本机工作区。SSH 和 WSL 工作区显示不支持提示，不会向远程工作区的本机占位目录写入项目 MCP 配置。

## 安装与手动配置

在 DSH 的 **插件 → 添加插件** 中输入 `@muou000/dsh-local-mcp` 安装 npm 版本。本地开发时，在同一入口选择本仓库的绝对目录。

插件名称为“项目 MCP”，插件条目 ID 为 `local-project-mcp`。本地目录安装链接到源码；修改插件 JavaScript 后需要重启 Host 才能加载新的模块。

1. 在项目根目录创建 `.dsh/mcp.json`，示例见下文和 `examples/mcp.json`。
2. 打开 **设置 → 插件配置**，找到“项目 MCP”，在 **信任的项目根目录 / trustedRoots** 中添加配置文件所属项目根目录的**绝对路径**，例如 `D:\code\my-project`。配置值是路径字符串；只有在 JSON 中才需双写反斜杠。
3. 新建该项目的会话；继续原有会话时，请重启 Host 后恢复它。首轮请求前会完成连接和工具发现。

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

信任名单是实时设置，保存时不会重载管理界面。管理页取消信任会停止对应根目录现有连接。启动和调用超时等普通配置修改仍会重载插件，之后请新建会话，或重启 Host 后恢复原会话。配置持久化统一通过 DSH ConfigEditor / Settings；插件不直接重写 profile 配置文件。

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

文件必须是最多 1 MiB 的 UTF-8 JSON；`.dsh` 必须是普通目录，`mcp.json` 必须是普通文件，符号链接会被拒绝。未知字段、跨 transport 字段和错误类型会导致整份项目配置拒绝加载。所有条目先校验，再挂载服务器；任一服务器最终启动失败，会回滚该 Agent 的全部项目连接。全局服务继续可用。单条 disabled 配置跳过必填项及环境变量查找，但仍校验已提供字段。

`env` 和 `headers` 中支持两种引用：

- `${credential:NAME}`：交给 DSH MCP client 从凭据服务解析，沿用其诊断脱敏机制；建议用于 token 等秘密。
- `${env:NAME}`：从 **DSH Host 进程**环境读取，缺失时报错，空字符串有效。用于普通本机参数；配置解析错误不会回显值。环境值中的模板标记不会作为新的引用执行。

其他字段不接受模板。字段不会进行 shell 展开；stdio 使用命令和参数数组。`enabled: false` 不代表禁用全局服务。

## 工作区与生命周期

- 以**各会话不可变的初始 `header.cwd`**为发现起点，向上寻找最近的 `.dsh/mcp.json`；遇到 `.git` 目录或 Git worktree 的 `.git` 文件即停止，仍检查仓库根的配置。
- 选中的配置根固定到该 Agent 的生命周期，普通 `cd` 不会切换 MCP。手动修改磁盘文件后请新建或恢复 Agent。管理操作只会为初始目录与工作区根相同、尚未对话且没有项目连接的 Agent 补加载；加载期间首条输入排队等候。
- 每个 Agent 独立装配，包括子 Agent。子 Agent 按自己的 session header 初始目录发现配置：默认目录沿用 DSH 的创建语义，显式指定到另一项目时可以加载另一项目配置。已有 Agent 在安装插件时不会中途加入工具，需新建会话，或重启 Host 后恢复原会话。
- 不同 Agent 可使用相同 `serverName`；同一项目的多个 Agent 分别持有连接。没有跨 Agent 连接池。
- 保留全局和 preset 继承的 MCP。若项目条目与继承服务重名，整份项目配置拒绝加载并提示改名，包含禁用、未连接、失败或零工具的继承实例。未实现同名替换和局部屏蔽全局服务器。请在全局与项目中始终使用不同名称，运行中也避免新增同名全局服务。
- 首次连接或工具发现失败时，如果内置 MCP client 已安排重连且 `startupTimeoutMs` 还有余量，插件会等待一次重试，不重启其他服务。缺少凭据、清理失败或超时不会另起重试。成功后的掉线重连仍由内置客户端负责。
- Agent 销毁或插件卸载均会停止项目连接，并清理工具、资源和服务器指令。
- 只接受已知的本机 `LocalFileSystem` provider 及其 sandbox 子类。SSH 和其他远程文件系统跳过，不会把远程路径误当成本机命令目录。

## 排查问题

工具名为 `mcp__服务名__工具名`。全局 MCP 管理页只管理全局服务，此插件的局部连接不会出现在该列表中。

工作区管理页按会话显示连接状态和已注册工具数。只提供资源的服务可以有 0 个工具。对于名为 `codegraph` 的项目服务，插件额外检查 `mcp__codegraph__codegraph_explore` 是否对该 Agent 可见；缺失时给出提示，保留其他连接。工具可用时，提示模型优先用它查询已索引的源码，结果不全、过时或文件未被索引时可回退到本地检索。该提示不强制调用，也不会创建索引。

发现未信任、配置错误、名称冲突或启动失败时，插件会向对应会话注入一条 `[Project MCP]` 提示，并写入 Host 日志。会话仍可正常使用其他工具；成功加载会在 Host 日志中记录服务名和配置路径。凭据缺失按首次启动失败处理，补齐凭据后新建会话，或重启 Host 后恢复原会话。运行中的网络重连详情见内置 MCP client 的 Host 诊断。

没有配置文件或文件系统不属于本机 provider 时，不加载也不注入提示。管理页中点击刷新可重新读取文件和连接状态；此版仍不自动重载运行中 Agent 的项目配置，也没有本机覆盖层。

`project_mcp_manage` 智能体工具与管理页面调用相同的读写操作。工具返回会遮蔽环境变量、请求头值及 URL 中的凭据；只读会话不能写配置，工作区写入权限限定在会话可写范围内，修改全局配置需要完整访问权限。工具没有授权或撤销项目信任的操作，项目信任由用户在界面中确认。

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

第一组测试使用真实 MCP client 验证连接、调用、同名服务隔离、cwd、资源与指令隔离、启动失败回滚和 Agent/插件清理。第二组测试使用真实 Connection 客户端与 Host 路由、原生 Settings、Loader、MCP manager 和工具注册器，验证工作区与全局 CRUD、状态、并发冲突、用户授权、即时撤销连接、工具/界面同义操作、只读拒绝及路由卸载；profile 持久化边界使用隔离临时目录，不修改当前 profile。

脚本通过 `DSH_NODE_EXECUTABLE` 的 Electron Node 模式执行，从当前安装定位 DSH 组件，不调用 LLM。UI/UX 已经静态审查，主题 token 与已安装界面核对。没有浏览器控制工具时，实际菜单出现、面板操作、浅深色视觉和图标渲染仍须在运行界面确认。
