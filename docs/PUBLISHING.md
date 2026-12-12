# npm 发布

[GitHub](https://github.com/muou000/dsh-local-mcp) · [npm](https://www.npmjs.com/package/@muou000/dsh-local-mcp)

## 发布流程

1. 更新 `package.json`、`package-lock.json` 中的版本和 README 的变更说明。执行下方本地验证和 README 中的两组 Desktop 集成测试。
2. 提交并推送 `main`，等待对应提交的 [CI](https://github.com/muou000/dsh-local-mcp/actions/workflows/ci.yml) 在 Windows 与 Ubuntu 上通过。普通推送、PR 和手动运行 CI 不发布。
3. 确认当前提交就是通过 CI 的提交，再推送相应标签。例如：

```sh
git tag -a v0.2.2 -m "Release 0.2.2"
git push origin v0.2.2
```

4. [发布任务](https://github.com/muou000/dsh-local-mcp/actions/workflows/publish.yml) 只接受与包版本相符的 `v*` 标签，重复运行双平台 CI，再核对 Ubuntu 上传的 tarball 与标签源码，发布该文件并附带 provenance。稳定版本使用 `latest`，预发布版本使用 `next`。
5. 发布后用 `npm view @muou000/dsh-local-mcp dist-tags --registry=https://registry.npmjs.org` 核对版本。失败时先核对 npm 是否已收到该版本；已发布的版本不能覆盖。

## 本地验证

```sh
npm ci --ignore-scripts
npm run check
npm test
node -e "require('node:fs').mkdirSync('artifacts', { recursive: true })"
npm pack --ignore-scripts --pack-destination artifacts
node scripts/check-tarball.mjs
```

已有多个压缩包时，将本次生成的文件路径传给 `check-tarball.mjs`。检查包含完整包清单和每个运行时文件的内容；不需要安装 DSH 即可执行。Desktop 集成测试需在安装了 DSH 的机器上单独运行。

## npm Trusted Publishing

本包已使用 [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)。npm 设置中指定 GitHub 仓库 `muou000/dsh-local-mcp`、工作流 `publish.yml`、无 Environment，并允许直接发布。仅发布 job 具有 `id-token: write` 权限，使用 Node 24 和 npm OIDC，无需配置令牌或切换认证模式。更改仓库名称或工作流文件名时需同步更新 npm 设置。
