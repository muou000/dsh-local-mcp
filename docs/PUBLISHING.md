# npm 发布

包名：`@muou000/dsh-local-mcp`

仓库：<https://github.com/muou000/dsh-local-mcp>

## CI 与发布边界

- 推送到 `main`、Pull Request 和手动运行 **CI** 时，在 GitHub 托管的 Windows、Ubuntu runner 上执行包检查和全部单元测试，并验证真实 tarball 的文件清单。
- 运行时代码与单元测试只用 Node 内置模块；CI 的 workflow 语法检查使用锁文件中固定的 `yaml` 开发依赖。DSH Desktop 集成测试依赖本机安装，按 README 中的脚本单独执行，不将普通 CI 冒充完整 GUI 测试。
- 仅推送 `v*` 标签触发 **Publish npm package**。发布再次复用同一个 Windows/Ubuntu 检查流程，只上传和发布通过检查的 tarball。
- 标签必须严格等于 `v` 加 `package.json` 中的版本。例如 `0.2.1` 对应 `v0.2.1`。稳定版本发布到 `latest`，带预发布后缀的版本发布到 `next`。
- 发布 job 才有 `id-token: write`；检查 job 不接收 npm 凭据。GitHub Actions 使用固定 commit SHA。

## 首次发布

新的包还未出现在 npm 时，先创建 npm 包，再配置 trusted publishing。推荐在维护者自己的终端完成一次交互式发布：

```sh
npm login
npm run check
npm test
npm publish --access public
```

这一步使用维护者的 npm 账号和 2FA；不要将 token 提交到 Git，也不要把 token 粘贴进 issue 或聊天。

如果首次发布需要由 GitHub Actions 执行，可使用短期引导令牌：

1. 在 npm 创建 **granular access token**，给 `@muou000` scope 授予 **Read and write (publish and stage)**，并启用 **Bypass 2FA**。新包不存在时应授权 scope，而不是选择一个尚不存在的包。
2. 在 GitHub 仓库 **Settings → Secrets and variables → Actions → Secrets** 中新增 `NPM_TOKEN`。
3. `NPM_USE_OIDC` 不设置或不为 `true` 时，发布 job 使用此 secret。缺失令牌会在发布前给出明确错误，不会静默切换认证模式。

此令牌方式只用于引导或临时兼容。npm 当前政策计划在 **2027 年 1 月**移除 granular token 的直接发布权限，应尽快切换到下面的 trusted publishing。

## 配置 npm trusted publishing（长期方式）

包已存在后，在 npm 的包设置中新增 GitHub Actions trusted publisher：

| 设置项 | 值 |
| --- | --- |
| Organization or user | `muou000` |
| Repository | `dsh-local-mcp` |
| Workflow filename | `publish.yml` |
| Environment | 留空；当前 workflow 没有配置 environment |
| Publishing permission | 明确允许直接 `npm publish` |

当前 npm 对新建 publisher 默认使用 stage-only 权限；本 workflow 执行直接发布，因此必须显式允许 `npm publish`。新配置还需在 **两天内**完成首次成功发布验证，否则会过期。

随后在 GitHub **Settings → Secrets and variables → Actions → Variables** 中设置：

```text
NPM_USE_OIDC=true
```

OIDC 发布步骤不注入 `NODE_AUTH_TOKEN`。验证成功后删除引导用的 `NPM_TOKEN`。不要使用 `npm whoami` 判断 OIDC 是否可用；npm 会在实际 publish 时验证 publisher。

workflow 使用最新可用的 Node 24；npm trusted publishing 至少需要 Node 22.14 和 npm 11.5.1。公开仓库与公开包支持自动生成 npm provenance，包的 repository metadata 已与本仓库匹配。

## 发布一个版本

先修改版本并确保变更已合入 `main`，等待 CI 成功，再推送匹配标签：

```sh
npm version patch
# 检查生成的提交和标签后推送：
git push origin main --follow-tags
```

首次要发布仓库中现有的 `0.2.0` 时，不必先增加版本：

```sh
git tag v0.2.0
git push origin v0.2.0
```

工作流失败时先查看 Actions 日志。认证失败通常需要维护者修正 npm publisher 或仓库 secret，再重新运行失败的 job；不要重复创建相同 npm 版本，npm 不允许覆盖已发布版本。

## 本地验证打包产物

```sh
npm run check
npm test
node -e "require('node:fs').mkdirSync('artifacts', { recursive: true })"
npm pack --ignore-scripts --pack-destination artifacts
node scripts/check-tarball.mjs
```

`check-tarball` 要求 artifacts 中只有一个 tarball，或显式提供其文件路径。它核对所有发布文件及其内容，确保 Host 模块、浏览器入口、双语资源、图标、示例和许可证齐全，并拒绝测试、CI 或本机配置混入 npm 包。

## 官方资料

- [npm trusted publishers](https://docs.npmjs.com/trusted-publishers/)
- [npm access tokens](https://docs.npmjs.com/about-access-tokens/)
- [GitHub Actions 向 npm 发布包](https://docs.github.com/en/actions/use-cases-and-examples/publishing-packages/publishing-nodejs-packages)
