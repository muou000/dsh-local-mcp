import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ConfigError, discoverConfig, loadWorkspaceConfig } from '../config.js';

async function fixture(t) {
  const base = await mkdtemp(join(tmpdir(), 'dsh-local-mcp-config-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  await mkdir(join(base, '.git'));
  return base;
}

async function putConfig(root, value, { raw = false } = {}) {
  const path = join(root, '.dsh', 'mcp.json');
  await mkdir(join(root, '.dsh'), { recursive: true });
  await writeFile(path, raw ? value : JSON.stringify(value), 'utf8');
  return path;
}

async function rejectConfig(t, value, pattern, options) {
  const root = await fixture(t);
  const path = await putConfig(root, value, options);
  await assert.rejects(loadWorkspaceConfig(root, { env: {} }), (error) => {
    assert.ok(error instanceof ConfigError);
    assert.equal(error.code, 'ERR_MCP_CONFIG');
    assert.equal(error.path, path);
    assert.match(error.message, pattern);
    return true;
  });
}

test('discovery returns null without a configuration', async (t) => {
  const root = await fixture(t);
  const child = join(root, 'nested', 'deeper');
  await mkdir(child, { recursive: true });
  assert.equal(await discoverConfig(child), null);
  assert.equal(await loadWorkspaceConfig(child), null);
});

test('discovery chooses the nearest ancestor and accepts file anchors', async (t) => {
  const base = await fixture(t);
  await putConfig(base, { mcpServers: {} });
  const root = join(base, 'project');
  const path = await putConfig(root, { mcpServers: {} });
  const child = join(root, 'src', 'nested');
  await mkdir(child, { recursive: true });
  const anchor = join(child, 'source.js');
  await writeFile(anchor, '');
  assert.deepEqual(await discoverConfig(child), { root, path });
  assert.deepEqual(await discoverConfig(anchor), { root, path });
  assert.deepEqual(await loadWorkspaceConfig(anchor), { root, path, servers: [] });
});

test('both repository directories and worktree files stop discovery', async (t) => {
  const base = await fixture(t);
  await putConfig(base, { mcpServers: {} });
  for (const type of ['directory', 'file']) {
    const root = join(base, type);
    const child = join(root, 'src');
    await mkdir(child, { recursive: true });
    if (type === 'directory') await mkdir(join(root, '.git'));
    else await writeFile(join(root, '.git'), 'gitdir: ../worktrees/project');
    assert.equal(await discoverConfig(child), null);
    const path = await putConfig(root, { mcpServers: {} });
    assert.deepEqual(await discoverConfig(child), { root, path });
  }
});

test('a malformed nearer configuration never falls back to its parent', async (t) => {
  const base = await fixture(t);
  await putConfig(base, { mcpServers: {} });
  const root = join(base, 'project');
  const path = await putConfig(root, '{broken-json', { raw: true });
  await assert.rejects(loadWorkspaceConfig(root), (error) => {
    assert.ok(error instanceof ConfigError);
    assert.equal(error.path, path);
    assert.match(error.message, /valid JSON/);
    return true;
  });
});

test('invalid anchor and non-file configuration paths produce ConfigError', async (t) => {
  const root = await fixture(t);
  for (const anchor of ['', null, 42, join(root, 'missing')]) {
    await assert.rejects(discoverConfig(anchor), ConfigError);
  }
  await mkdir(join(root, '.dsh', 'mcp.json'), { recursive: true });
  await assert.rejects(discoverConfig(root), /regular file/);
});

test('discovery rejects symbolic links for the .dsh directory and MCP file', async (t) => {
  const root = await fixture(t);
  const outside = await mkdtemp(join(tmpdir(), 'dsh-local-mcp-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  const target = await putConfig(outside, { mcpServers: {} });
  const localDirectory = join(root, '.dsh');
  await mkdir(localDirectory);
  try {
    await symlink(target, join(localDirectory, 'mcp.json'), 'file');
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) {
      t.skip('This platform does not permit creating symbolic links.');
      return;
    }
    throw error;
  }
  await assert.rejects(discoverConfig(root), /must not be a symbolic link/);
  await rm(localDirectory, { recursive: true });
  try {
    await symlink(join(outside, '.dsh'), localDirectory, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) {
      t.skip('This platform does not permit creating directory symbolic links.');
      return;
    }
    throw error;
  }
  await assert.rejects(discoverConfig(root), /must not be a symbolic link/);
  await assert.rejects(loadWorkspaceConfig(root), /must not be a symbolic link/);
});

test('loads all supported transports into the agreed client shape', async (t) => {
  const root = await fixture(t);
  const path = await putConfig(root, {
    mcpServers: {
      '9_local': { transport: 'stdio', command: 'node', args: ['tool.js', '--ok'], enabled: true },
      remote: { transport: 'streamable-http', url: 'https://example.test/mcp', headers: { Accept: 'application/json' } },
      insecure: { transport: 'streamable-http', url: 'http://127.0.0.1:8000/mcp' },
    },
  });
  assert.deepEqual(await loadWorkspaceConfig(root), {
    root, path,
    servers: [
      { serverName: '9_local', transport: 'stdio', command: 'node', args: ['tool.js', '--ok'], cwd: root },
      { serverName: 'remote', transport: 'streamable-http', url: 'https://example.test/mcp', headers: { Accept: 'application/json' } },
      { serverName: 'insecure', transport: 'streamable-http', url: 'http://127.0.0.1:8000/mcp' },
    ],
  });
});

test('stdio cwd is resolved against the selected root independently of process cwd', async (t) => {
  const root = await fixture(t);
  const nested = join(root, 'src', 'deep');
  await mkdir(nested, { recursive: true });
  await putConfig(root, {
    mcpServers: {
      default: { transport: 'stdio', command: 'node' },
      relative: { transport: 'stdio', command: 'node', cwd: 'tools' },
      absolute: { transport: 'stdio', command: 'node', cwd: nested },
    },
  });
  const before = process.cwd();
  try {
    process.chdir(nested);
    const loaded = await loadWorkspaceConfig(root);
    assert.equal(loaded.root, root);
    assert.deepEqual(loaded.servers.map((server) => server.cwd), [root, resolve(root, 'tools'), nested]);
  } finally {
    process.chdir(before);
  }
});

test('disabled placeholders omit required fields and skip environment lookup', async (t) => {
  const root = await fixture(t);
  await putConfig(root, {
    mcpServers: {
      reserve: { enabled: false },
      process: { enabled: false, transport: 'stdio', env: { SECRET: '${env:MISSING}' } },
      remote: { enabled: false, transport: 'streamable-http', headers: { Authorization: '${env:MISSING}' } },
      partial: { enabled: false, args: ['--reserved'], cwd: 'future' },
      active: { transport: 'stdio', command: 'node' },
    },
  });
  const loaded = await loadWorkspaceConfig(root, { env: {} });
  assert.deepEqual(loaded.servers, [{ serverName: 'active', transport: 'stdio', command: 'node', cwd: root }]);
});

test('disabled placeholders cannot mix both transports even without a transport selector', async (t) => {
  await rejectConfig(t, { mcpServers: { mixed: { enabled: false, args: [], headers: {} } } }, /mix/);
});

test('env and headers interpolate own variables once, including repeated and empty values', async (t) => {
  const root = await fixture(t);
  await putConfig(root, {
    mcpServers: {
      local: {
        transport: 'stdio', command: 'node', args: ['tool.js'],
        env: { TOKEN: 'prefix-${env:TOKEN}-${env:TOKEN}', EMPTY: '${env:EMPTY}', LITERAL: '${credential:api_key}' },
      },
      remote: { transport: 'streamable-http', url: 'https://example.test/mcp', headers: { Authorization: 'Bearer ${env:TOKEN}', Empty: '${env:EMPTY}' } },
    },
  });
  const loaded = await loadWorkspaceConfig(root, { env: { TOKEN: 'secret', EMPTY: '' } });
  assert.deepEqual(loaded.servers[0], {
    serverName: 'local', transport: 'stdio', command: 'node', args: ['tool.js'], cwd: root,
    env: { TOKEN: 'prefix-secret-secret', EMPTY: '', LITERAL: '${credential:api_key}' },
  });
  assert.deepEqual(loaded.servers[1].headers, { Authorization: 'Bearer secret', Empty: '' });
});

test('environment lookup rejects missing, inherited and non-string values', async (t) => {
  const root = await fixture(t);
  await putConfig(root, { mcpServers: { server: { transport: 'stdio', command: 'node', env: { TOKEN: '${env:TOKEN}' } } } });
  for (const env of [{}, { TOKEN: undefined }, Object.create({ TOKEN: 'inherited' }), { TOKEN: 12 }, { TOKEN: null }]) {
    await assert.rejects(loadWorkspaceConfig(root, { env }), ConfigError);
  }
  await assert.rejects(loadWorkspaceConfig(root, { env: null }), ConfigError);
});

test('default environment source is process.env', async (t) => {
  const root = await fixture(t);
  const key = `DSH_CONFIG_TEST_${process.pid}`;
  const previous = process.env[key];
  process.env[key] = 'from-process';
  t.after(() => {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  });
  await putConfig(root, { mcpServers: { server: { transport: 'stdio', command: 'node', env: { VALUE: '${env:' + key + '}' } } } });
  assert.deepEqual((await loadWorkspaceConfig(root)).servers[0].env, { VALUE: 'from-process' });
});

test('strict schema rejects malformed documents and unsupported transports', async (t) => {
  const cases = [
    ['null document', null, /config/],
    ['array document', [], /config/],
    ['missing servers', {}, /mcpServers/],
    ['servers array', { mcpServers: [] }, /mcpServers/],
    ['unknown top field', { mcpServers: {}, local: {} }, /unknown field/],
    ['server null', { mcpServers: { server: null } }, /must be an object/],
    ['server array', { mcpServers: { server: [] } }, /must be an object/],
    ['unknown server field', { mcpServers: { server: { transport: 'stdio', command: 'node', shell: true } } }, /unknown field/],
    ['missing transport', { mcpServers: { server: { command: 'node' } } }, /transport.*required/],
    ['legacy http transport', { mcpServers: { server: { transport: 'http', url: 'https://example.test' } } }, /stdio or streamable-http/],
    ['sse transport', { mcpServers: { server: { transport: 'sse', url: 'https://example.test' } } }, /stdio or streamable-http/],
    ['nonboolean enabled', { mcpServers: { server: { enabled: 'false', transport: 'stdio', command: 'node' } } }, /enabled.*boolean/],
    ['missing command', { mcpServers: { server: { transport: 'stdio' } } }, /command.*required/],
    ['missing url', { mcpServers: { server: { transport: 'streamable-http' } } }, /url.*required/],
    ['stdio with url', { mcpServers: { server: { transport: 'stdio', command: 'node', url: 'https://example.test' } } }, /stdio does not accept/],
    ['http with command', { mcpServers: { server: { transport: 'streamable-http', url: 'https://example.test', command: 'node' } } }, /process fields/],
    ['http with env', { mcpServers: { server: { transport: 'streamable-http', url: 'https://example.test', env: {} } } }, /process fields/],
    ['empty command', { mcpServers: { server: { transport: 'stdio', command: ' ' } } }, /command.*empty/],
    ['nonstr command', { mcpServers: { server: { transport: 'stdio', command: 1 } } }, /command.*string/],
    ['NUL command', { mcpServers: { server: { transport: 'stdio', command: 'node\0' } } }, /NUL/],
    ['args object', { mcpServers: { server: { transport: 'stdio', command: 'node', args: {} } } }, /args.*array/],
    ['args nonstr element', { mcpServers: { server: { transport: 'stdio', command: 'node', args: [1] } } }, /args.*string/],
    ['empty cwd', { mcpServers: { server: { transport: 'stdio', command: 'node', cwd: '' } } }, /cwd.*empty/],
    ['env array', { mcpServers: { server: { transport: 'stdio', command: 'node', env: [] } } }, /env.*object/],
    ['env nonstr value', { mcpServers: { server: { transport: 'stdio', command: 'node', env: { KEY: false } } } }, /env.*string/],
    ['env invalid key', { mcpServers: { server: { transport: 'stdio', command: 'node', env: { 'A=B': 'x' } } } }, /environment variable name/],
    ['headers array', { mcpServers: { server: { transport: 'streamable-http', url: 'https://example.test', headers: [] } } }, /headers.*object/],
    ['headers nonstr value', { mcpServers: { server: { transport: 'streamable-http', url: 'https://example.test', headers: { Accept: false } } } }, /headers.*string/],
    ['headers invalid name', { mcpServers: { server: { transport: 'streamable-http', url: 'https://example.test', headers: { 'Bad Name': 'x' } } } }, /header name/],
    ['headers duplicate name', { mcpServers: { server: { transport: 'streamable-http', url: 'https://example.test', headers: { Authorization: 'x', authorization: 'y' } } } }, /duplicate header/],
    ['headers CRLF', { mcpServers: { server: { transport: 'streamable-http', url: 'https://example.test', headers: { Accept: 'x\r\ny' } } } }, /line breaks/],
    ['relative url', { mcpServers: { server: { transport: 'streamable-http', url: '/mcp' } } }, /HTTP or HTTPS/],
    ['file url', { mcpServers: { server: { transport: 'streamable-http', url: 'file:///secret' } } }, /HTTP or HTTPS/],
    ['ws url', { mcpServers: { server: { transport: 'streamable-http', url: 'ws://example.test' } } }, /HTTP or HTTPS/],
    ['url whitespace', { mcpServers: { server: { transport: 'streamable-http', url: ' https://example.test ' } } }, /HTTP or HTTPS/],
  ];
  for (const [name, value, pattern] of cases) {
    await t.test(name, async (t) => rejectConfig(t, value, pattern));
  }
});

test('server names match the MCP client limit and allow numeric starts', async (t) => {
  for (const name of ['', 'contains.dot', 'contains space', 'a'.repeat(33), '服务']) {
    await t.test(name || 'empty', async (t) => {
      await rejectConfig(t, { mcpServers: { [name]: { transport: 'stdio', command: 'node' } } }, /invalid server name/);
    });
  }
  const root = await fixture(t);
  const names = ['0', '_', '-', 'a'.repeat(32), '__proto__'];
  await putConfig(root, { mcpServers: Object.fromEntries(names.map((name) => [name, { transport: 'stdio', command: 'node' }])) });
  assert.deepEqual((await loadWorkspaceConfig(root)).servers.map((server) => server.serverName), names);
});

test('disabled entries still reject invalid provided fields and template syntax', async (t) => {
  const cases = [
    [{ enabled: false, extra: true }, /unknown field/],
    [{ enabled: false, transport: 'sse' }, /stdio or streamable-http/],
    [{ enabled: false, command: 1 }, /command.*string/],
    [{ enabled: false, transport: 'stdio', url: 'https://example.test' }, /stdio does not accept/],
    [{ enabled: false, url: 'file:///invalid' }, /HTTP or HTTPS/],
    [{ enabled: false, env: { TOKEN: '${env:}' } }, /invalid environment variable reference/],
    [{ enabled: false, env: { TOKEN: '${env:MISSING' } }, /invalid template reference/],
  ];
  for (const [index, [server, pattern]] of cases.entries()) {
    await t.test(String(index), async (t) => rejectConfig(t, { mcpServers: { server } }, pattern));
  }
});

test('all entries are structurally validated before environment expansion', async (t) => {
  await rejectConfig(t, {
    mcpServers: {
      first: { transport: 'stdio', command: 'node', env: { VALUE: '${env:MISSING}' } },
      later: { transport: 'stdio' },
    },
  }, /later.command.*required/);
});

test('expanded values are validated and diagnostics never contain credentials', async (t) => {
  const root = await fixture(t);
  const secret = 'super-private-test-secret';
  await putConfig(root, '{"mcpServers":{"token":"' + secret, { raw: true });
  await assert.rejects(loadWorkspaceConfig(root), (error) => {
    assert.ok(error instanceof ConfigError);
    assert.ok(!String(error.stack).includes(secret));
    assert.equal(error.cause, undefined);
    return true;
  });
  await putConfig(root, { mcpServers: { secret: { transport: 'streamable-http', url: 'file:///' + secret } } });
  await assert.rejects(loadWorkspaceConfig(root), (error) => !String(error.stack).includes(secret));
  await putConfig(root, { mcpServers: { secret: { transport: 'streamable-http', url: 'https://example.test', headers: { Authorization: 'Bearer ${env:TOKEN}', Other: '${env:MISSING}' } } } });
  await assert.rejects(loadWorkspaceConfig(root, { env: { TOKEN: secret } }), (error) => {
    assert.match(error.message, /MISSING/);
    assert.ok(!String(error.stack).includes(secret));
    return true;
  });
  await putConfig(root, { mcpServers: { secret: { transport: 'streamable-http', url: 'https://example.test', headers: { Authorization: '${env:TOKEN}' } } } });
  await assert.rejects(loadWorkspaceConfig(root, { env: { TOKEN: secret + '\r\ninjected: true' } }), /line breaks/);
  await putConfig(root, { mcpServers: { secret: { transport: 'stdio', command: 'node', env: { TOKEN: '${env:TOKEN}' } } } });
  await assert.rejects(loadWorkspaceConfig(root, { env: { TOKEN: secret + '\0' } }), /NUL/);
});

test('configuration size is bounded at exactly one MiB and invalid UTF-8 is rejected', async (t) => {
  const root = await fixture(t);
  const json = '{"mcpServers":{}}';
  const maximum = 1024 * 1024;
  await putConfig(root, json + ' '.repeat(maximum - Buffer.byteLength(json)), { raw: true });
  assert.deepEqual((await loadWorkspaceConfig(root)).servers, []);
  await putConfig(root, json + ' '.repeat(maximum - Buffer.byteLength(json) + 1), { raw: true });
  await assert.rejects(loadWorkspaceConfig(root), /1 MiB size limit/);
  const path = await putConfig(root, json);
  await writeFile(path, Buffer.from([0x7b, 0x22, 0xff, 0x22, 0x3a, 0x31, 0x7d]));
  await assert.rejects(loadWorkspaceConfig(root), /valid UTF-8 JSON/);
});

test('only env and credential template kinds are accepted and credentials stay in env or headers', async (t) => {
  const cases = [
    [{ transport: 'stdio', command: '${credential:binary}' }, /only supported in env and headers/],
    [{ transport: 'stdio', command: 'node', args: ['${credential:arg}'] }, /only supported in env and headers/],
    [{ transport: 'stdio', command: 'node', cwd: '${credential:directory}' }, /only supported in env and headers/],
    [{ transport: 'streamable-http', url: 'https://example.test/${credential:key}' }, /only supported in env and headers/],
    [{ transport: 'stdio', command: '${env:COMMAND}' }, /only supported in env and headers/],
    [{ transport: 'stdio', command: 'node', args: ['${env:ARG}'] }, /only supported in env and headers/],
    [{ transport: 'stdio', command: 'node', cwd: '${env:ROOT}' }, /only supported in env and headers/],
    [{ transport: 'streamable-http', url: 'https://example.test/${env:PATH}' }, /only supported in env and headers/],
    [{ transport: 'stdio', command: '${unknown:value}' }, /only supported in env and headers/],
    [{ transport: 'stdio', command: 'node', args: ['${unfinished'] }, /only supported in env and headers/],
    [{ transport: 'stdio', command: 'node', env: { KEY: '${workspace:root}' } }, /unsupported template reference/],
    [{ transport: 'stdio', command: 'node', env: { KEY: '${credential:}' } }, /invalid credential reference/],
    [{ transport: 'stdio', command: 'node', env: { KEY: '${credential:bad name}' } }, /invalid credential reference/],
    [{ transport: 'stdio', command: 'node', env: { KEY: '${env:2INVALID}' } }, /invalid environment variable reference/],
    [{ transport: 'streamable-http', url: 'http:example.test' }, /absolute HTTP or HTTPS/],
  ];
  for (const [index, [server, pattern]] of cases.entries()) {
    await t.test(String(index), async (t) => rejectConfig(t, { mcpServers: { server } }, pattern));
  }
  const root = await fixture(t);
  await putConfig(root, { mcpServers: { remote: { transport: 'streamable-http', url: 'https://example.test', headers: { Authorization: 'Bearer ${credential:api_key}' } } } });
  assert.equal((await loadWorkspaceConfig(root)).servers[0].headers.Authorization, 'Bearer ${credential:api_key}');
});

test('credential names match client identifiers in both env and headers', async (t) => {
  for (const name of ['foo-bar', 'foo.bar', '1foo', 'with space', '']) {
    await t.test(name || 'empty', async (t) => {
      const root = await fixture(t);
      for (const server of [
        { transport: 'stdio', command: 'node', env: { VALUE: '${credential:' + name + '}' } },
        { transport: 'streamable-http', url: 'https://example.test', headers: { Authorization: '${credential:' + name + '}' } },
      ]) {
        await putConfig(root, { mcpServers: { server } });
        await assert.rejects(loadWorkspaceConfig(root), /invalid credential reference/);
      }
    });
  }
  const root = await fixture(t);
  const valid = '${credential:_} ${credential:ApiKey_2} ${credential:foo}';
  await putConfig(root, { mcpServers: { server: { transport: 'stdio', command: 'node', env: { VALUE: valid } } } });
  assert.equal((await loadWorkspaceConfig(root)).servers[0].env.VALUE, valid);
});

test('substituted env values cannot inject any client template syntax', async (t) => {
  const root = await fixture(t);
  for (const server of [
    { transport: 'stdio', command: 'node', env: { VALUE: '${env:VALUE}' } },
    { transport: 'streamable-http', url: 'https://example.test', headers: { Authorization: '${env:VALUE}' } },
  ]) {
    await putConfig(root, { mcpServers: { server } });
    for (const value of ['${credential:injected}', '${env:SECOND}', '${unknown:thing}', 'prefix-${unfinished']) {
      await assert.rejects(loadWorkspaceConfig(root, { env: { VALUE: value } }), (error) => {
        assert.ok(error instanceof ConfigError);
        assert.match(error.message, /must not contain template syntax/);
        assert.ok(!String(error.stack).includes(value));
        return true;
      });
    }
  }
});

test('prototype-looking environment keys remain inert own string properties', async (t) => {
  const root = await fixture(t);
  await putConfig(root, '{"mcpServers":{"server":{"transport":"stdio","command":"node","env":{"__proto__":"safe","constructor":"literal"}}}}', { raw: true });
  const env = (await loadWorkspaceConfig(root)).servers[0].env;
  assert.equal(Object.getPrototypeOf(env), Object.prototype);
  assert.ok(Object.hasOwn(env, '__proto__'));
  assert.equal(env.__proto__, 'safe');
  assert.equal(env.constructor, 'literal');
});
