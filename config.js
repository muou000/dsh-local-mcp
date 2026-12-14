import { open, stat, lstat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

export const MAX_CONFIG_BYTES = 1024 * 1024;

export const SERVER_NAME = /^[A-Za-z0-9_-]{1,32}$/;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const TRANSPORTS = new Set(['stdio', 'streamable-http']);
const COMMON_KEYS = ['transport', 'enabled'];
const STDIO_KEYS = ['command', 'args', 'env', 'cwd'];
const HTTP_KEYS = ['url', 'headers'];
const ALL_KEYS = new Set([...COMMON_KEYS, ...STDIO_KEYS, ...HTTP_KEYS]);

/** A configuration failure whose message never includes configuration values. */
export class ConfigError extends Error {
  constructor(message, { path, field } = {}) {
    super(message);
    this.name = 'ConfigError';
    this.code = 'ERR_MCP_CONFIG';
    if (path !== undefined) this.path = path;
    if (field !== undefined) this.field = field;
  }
}

function fail(message, path, field) {
  throw new ConfigError(
    field ? `Invalid MCP configuration (${field}): ${message}` : message,
    { path, field },
  );
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function has(object, key) {
  return Object.hasOwn(object, key);
}

async function maybeStat(path, { link = false } = {}) {
  try {
    return await (link ? lstat(path) : stat(path));
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    fail('Cannot inspect the MCP configuration location.', path);
  }
}

/**
 * Find the nearest .dsh/mcp.json above an existing directory or file anchor.
 * The candidate in each directory is checked before its .git boundary. Both
 * .git directories and worktree .git files stop discovery at that directory.
 * Returns absolute { root, path }, or null when no configuration was found.
 */
export async function discoverConfig(anchor) {
  if (typeof anchor !== 'string' || anchor.length === 0 || anchor.includes('\0')) {
    fail('The configuration anchor must be a non-empty filesystem path.');
  }
  const absolute = resolve(anchor);
  const anchorInfo = await maybeStat(absolute);
  if (!anchorInfo || (!anchorInfo.isDirectory() && !anchorInfo.isFile())) {
    fail('The configuration anchor must be an existing directory or file.', absolute);
  }

  let root = anchorInfo.isDirectory() ? absolute : dirname(absolute);
  for (;;) {
    const directory = join(root, '.dsh');
    const directoryInfo = await maybeStat(directory, { link: true });
    if (directoryInfo) {
      if (directoryInfo.isSymbolicLink()) fail('The .dsh directory must not be a symbolic link.', directory);
      if (!directoryInfo.isDirectory()) fail('The .dsh path must be a directory.', directory);
      const path = join(directory, 'mcp.json');
      const info = await maybeStat(path, { link: true });
      if (info) {
        if (info.isSymbolicLink()) fail('The MCP configuration must not be a symbolic link.', path);
        if (!info.isFile()) fail('The MCP configuration must be a regular file.', path);
        return { root, path };
      }
    }
    if (await maybeStat(join(root, '.git'), { link: true })) return null;
    const parent = dirname(root);
    if (parent === root) return null;
    root = parent;
  }
}

function validateString(value, path, field, { nonempty = false, header = false } = {}) {
  if (typeof value !== 'string') fail('must be a string.', path, field);
  if (nonempty && value.trim().length === 0) fail('must not be empty.', path, field);
  if (value.includes('\0')) fail('must not contain a NUL character.', path, field);
  if (header && /[\r\n]/.test(value)) fail('must not contain line breaks.', path, field);
}

function templateParts(value, path, field) {
  const parts = [];
  let offset = 0;
  for (;;) {
    const start = value.indexOf('${', offset);
    if (start === -1) {
      parts.push(value.slice(offset));
      return parts;
    }
    const end = value.indexOf('}', start);
    if (end === -1) fail('contains an invalid template reference.', path, field);
    const expression = value.slice(start + 2, end);
    if (expression.startsWith('env:')) {
      const name = expression.slice(4);
      if (!ENV_NAME.test(name)) fail('contains an invalid environment variable reference.', path, field);
      parts.push(value.slice(offset, start), { name });
    } else if (expression.startsWith('credential:')) {
      const name = expression.slice(11);
      if (!ENV_NAME.test(name)) fail('contains an invalid credential reference.', path, field);
      parts.push(value.slice(offset, start), value.slice(start, end + 1));
    } else {
      fail('contains an unsupported template reference.', path, field);
    }
    offset = end + 1;
  }
}

function rejectTemplate(value, path, field) {
  if (value.includes('${')) {
    fail('templates are only supported in env and headers.', path, field);
  }
}

function validateMap(value, path, field, { header = false } = {}) {
  if (!isRecord(value)) fail('must be an object of strings.', path, field);
  const seen = new Set();
  for (const [key, item] of Object.entries(value)) {
    if (header) {
      if (!HEADER_NAME.test(key)) fail('contains an invalid header name.', path, field);
      const lower = key.toLowerCase();
      if (seen.has(lower)) fail('contains duplicate header names.', path, field);
      seen.add(lower);
    } else if (!key || /[=\0]/.test(key)) {
      fail('contains an invalid environment variable name.', path, field);
    }
    // Do not put arbitrary keys or their values in diagnostic messages.
    validateString(item, path, field, { header });
    if (item.includes('${')) templateParts(item, path, field);
  }
}

function validateLiteralString(value, path, field, options) {
  validateString(value, path, field, options);
  rejectTemplate(value, path, field);
}

function validateUrl(value, path, field) {
  validateLiteralString(value, path, field, { nonempty: true });
  if (value !== value.trim() || !/^https?:\/\//i.test(value)) {
    fail('must be an absolute HTTP or HTTPS URL.', path, field);
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    fail('must be an absolute HTTP or HTTPS URL.', path, field);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    fail('must use HTTP or HTTPS.', path, field);
  }
}

function validateServer(value, serverName, path) {
  const field = `mcpServers.${serverName}`;
  if (!isRecord(value)) fail('must be an object.', path, field);
  for (const key of Object.keys(value)) {
    if (!ALL_KEYS.has(key)) fail('contains an unknown field.', path, field);
  }
  if (has(value, 'enabled') && typeof value.enabled !== 'boolean') {
    fail('must be a boolean.', path, `${field}.enabled`);
  }
  const disabled = value.enabled === false;
  if (has(value, 'transport')) {
    if (!TRANSPORTS.has(value.transport)) {
      fail('must be stdio or streamable-http.', path, `${field}.transport`);
    }
  } else if (!disabled) {
    fail('is required.', path, `${field}.transport`);
  }

  if (!value.transport && HTTP_KEYS.some(key => has(value, key)) && STDIO_KEYS.some(key => has(value, key))) {
    fail('cannot mix stdio and HTTP fields.', path, field);
  }
  if (value.transport === 'stdio' && HTTP_KEYS.some((key) => has(value, key))) {
    fail('stdio does not accept URL or headers fields.', path, field);
  }
  if (value.transport === 'streamable-http' && STDIO_KEYS.some((key) => has(value, key))) {
    fail('streamable-http does not accept process fields.', path, field);
  }
  if (has(value, 'command')) validateLiteralString(value.command, path, `${field}.command`, { nonempty: true });
  if (has(value, 'args')) {
    if (!Array.isArray(value.args)) fail('must be an array of strings.', path, `${field}.args`);
    for (const arg of value.args) validateLiteralString(arg, path, `${field}.args`);
  }
  if (has(value, 'env')) validateMap(value.env, path, `${field}.env`);
  if (has(value, 'cwd')) validateLiteralString(value.cwd, path, `${field}.cwd`, { nonempty: true });
  if (has(value, 'url')) validateUrl(value.url, path, `${field}.url`);
  if (has(value, 'headers')) validateMap(value.headers, path, `${field}.headers`, { header: true });

  if (!disabled) {
    const required = value.transport === 'stdio' ? 'command' : 'url';
    if (!has(value, required)) fail('is required.', path, `${field}.${required}`);
  }
}

function expandMap(value, env, path, field, { header = false } = {}) {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (!item.includes('${env:')) return [key, item];
    const expanded = templateParts(item, path, field).map((part) => {
      if (typeof part === 'string') return part;
      const replacement = has(env, part.name) ? env[part.name] : undefined;
      if (replacement === undefined) {
        fail(`environment variable ${part.name} is not defined.`, path, field);
      }
      if (typeof replacement !== 'string') {
        fail(`environment variable ${part.name} must be a string.`, path, field);
      }
      if (replacement.includes('${')) {
        fail(`environment variable ${part.name} must not contain template syntax.`, path, field);
      }
      return replacement;
    }).join('');
    validateString(expanded, path, field, { header });
    return [key, expanded];
  }));
}

export async function readConfigText(path) {
  let file;
  try {
    const before = await regularConfigFile(path);
    file = await open(path, 'r');
    const info = await file.stat();
    if (!info.isFile()) fail('The MCP configuration must be a regular file.', path);
    const after = await regularConfigFile(path);
    if (!sameFile(info, before) || !sameFile(info, after)) {
      fail('The MCP configuration changed while opening; please retry.', path);
    }
    if (info.size > MAX_CONFIG_BYTES) fail('The MCP configuration exceeds the 1 MiB size limit.', path);
    // One extra byte detects a concurrent append without reserving 1 MiB for tiny files.
    const buffer = Buffer.alloc(info.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await file.read(buffer, length, buffer.length - length, null);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    if (length > MAX_CONFIG_BYTES) fail('The MCP configuration exceeds the 1 MiB size limit.', path);
    if (length !== info.size) fail('The MCP configuration changed while reading; please retry.', path);
    try {
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer.subarray(0, length));
    } catch {
      fail('The MCP configuration must contain valid UTF-8 JSON.', path);
    }
  } catch (error) {
    if (error instanceof ConfigError) throw error;
    fail('Cannot read the MCP configuration.', path);
  } finally {
    if (file) await file.close().catch(() => {});
  }
}

async function regularConfigFile(path) {
  const directory = await maybeStat(dirname(path), { link: true });
  if (!directory || directory.isSymbolicLink() || !directory.isDirectory()) {
    fail('The .dsh configuration directory must be a regular directory.', path);
  }
  const file = await maybeStat(path, { link: true });
  if (!file || file.isSymbolicLink() || !file.isFile()) {
    fail('The MCP configuration must be a regular file.', path);
  }
  return file;
}

function sameFile(left, right) {
  return left.dev === right.dev && left.ino === right.ino;
}

/**
 * Discover, read and validate the whole configuration before returning servers.
 * No configuration returns null. Otherwise returns { root, path, servers }, with
 * each server containing serverName, transport, and its transport's fields.
 * Only stdio and streamable-http are supported. stdio.cwd is always absolute,
 * defaults to root, and resolves relative paths against root, never process.cwd.
 * The configuration must be UTF-8 JSON of at most 1 MiB.
 *
 * Disabled entries may contain just { enabled: false }. Provided fields still
 * undergo shape, transport compatibility, URL and template syntax validation;
 * required fields and environment variable lookup are skipped. Disabled entries
 * never appear in servers. enabled is not passed to the MCP client.
 *
 * ${env:NAME} in env and headers is expanded once using own string properties of
 * options.env (process.env by default); missing variables fail, empty values are
 * valid. ${credential:NAME} is preserved only in env/headers for the MCP client;
 * both NAME forms use /^[A-Za-z_][A-Za-z0-9_]*$/. Other fields reject all templates.
 * Unknown or malformed templates and substituted env values containing '${' are
 * rejected, preventing a second client template pass from interpreting them.
 * Errors never include raw config, URLs or secret values.
 */
export async function loadWorkspaceConfig(anchor, { env = process.env } = {}) {
  const found = await discoverConfig(anchor);
  if (found === null) return null;
  const { root, path } = found;
  if (!isRecord(env)) fail('The environment source must be an object.', path);

  const text = await readConfigText(path);
  const config = parseConfigDocument(text, path);
  const servers = Object.entries(config.mcpServers)
    .filter(([, value]) => value.enabled !== false)
    .map(([name, value]) => resolveServer(name, value, root, path, env));
  return { root, path, servers };
}

/** Resolve one stored entry for a probe without enabling it or loading other servers. */
export function resolveServer(serverName, stored, root, path, env = process.env) {
  const value = { ...stored, enabled: true };
  validateServer(value, serverName, path);
  const server = { serverName, transport: value.transport };
  const field = `mcpServers.${serverName}`;
  if (value.transport === 'stdio') {
    server.command = value.command;
    if (has(value, 'args')) server.args = [...value.args];
    if (has(value, 'env')) server.env = expandMap(value.env, env, path, `${field}.env`);
    server.cwd = has(value, 'cwd') ? resolve(root, value.cwd) : root;
  } else {
    server.url = value.url;
    if (has(value, 'headers')) {
      server.headers = expandMap(value.headers, env, path, `${field}.headers`, { header: true });
    }
  }
  return server;
}

/** Validate stored configuration without resolving Host environment or credentials. */
export function validateConfigDocument(config, path = 'project MCP') {
  if (!isRecord(config)) fail('must be an object.', path, 'config');
  if (Object.keys(config).some((key) => key !== 'mcpServers')) fail('contains an unknown field.', path, 'config');
  if (!has(config, 'mcpServers') || !isRecord(config.mcpServers)) fail('must be an object.', path, 'mcpServers');
  for (const [serverName, value] of Object.entries(config.mcpServers)) {
    if (!SERVER_NAME.test(serverName)) fail('contains an invalid server name; use 1-32 letters, digits, underscores or hyphens.', path, 'mcpServers');
    validateServer(value, serverName, path);
  }
  return config;
}

export function parseConfigDocument(text, path) {
  let config;
  try { config = JSON.parse(text); }
  catch { fail('The MCP configuration must contain valid JSON.', path); }
  return validateConfigDocument(config, path);
}
