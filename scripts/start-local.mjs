import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const next = join(root, 'node_modules', 'next', 'dist', 'bin', 'next')
const postgresUser = 'rollcall'
const host = '127.0.0.1'

const exists = (path) => stat(path).then(() => true, (error) => {
  if (error.code === 'ENOENT') return false
  throw error
})

function run(command, args, { allowed = [0], ...options } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit', windowsHide: true, ...options })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (allowed.includes(code)) resolve(code)
      else reject(new Error(`${command} 退出（${signal ?? code}）`))
    })
  })
}

function listen(server, ...address) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(...address, () => {
      server.off('error', reject)
      resolve()
    })
  })
}

async function availablePort(preferred = 0) {
  const server = createServer()
  try {
    await listen(server, preferred, host)
  } catch (error) {
    if (preferred && ['EADDRINUSE', 'EACCES'].includes(error.code)) return availablePort()
    throw error
  }
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  return port
}

async function localSettings(folder) {
  const file = join(folder, 'settings.json')
  if (await exists(file)) return JSON.parse(await readFile(file, 'utf8'))
  const settings = {
    adminPassword: randomBytes(12).toString('base64url'),
    databasePassword: randomBytes(24).toString('base64url'),
  }
  await writeFile(file, JSON.stringify(settings, null, 2), { flag: 'wx', mode: 0o600 })
  return settings
}

async function prepareLocalDatabase(folder, password) {
  const binaries = await import('@embedded-postgres/windows-x64')
  const native = resolve(dirname(binaries.initdb), '..')
  const { version } = JSON.parse(await readFile(join(native, '..', 'package.json'), 'utf8'))
  const runtime = join(folder, 'postgres-runtime-' + version)
  // PostgreSQL's Windows utilities can misread a non-ASCII path to their bundled files.
  if (!(await exists(runtime))) {
    const temporaryRuntime = await mkdtemp(join(folder, 'runtime-'))
    await cp(native, temporaryRuntime, { recursive: true })
    await rename(temporaryRuntime, runtime)
  }
  const initdb = join(runtime, 'bin', 'initdb.exe')
  const pgCtl = join(runtime, 'bin', 'pg_ctl.exe')
  const options = { cwd: folder, env: { ...process.env, LC_MESSAGES: 'C' } }
  const data = join(folder, 'postgres')
  if (!(await exists(join(data, 'PG_VERSION')))) {
    console.log('正在初始化本机数据库…')
    const temporary = await mkdtemp(join(folder, 'init-'))
    const passwordFile = join(temporary, 'password.txt')
    const cluster = join(temporary, 'cluster')
    try {
      await writeFile(passwordFile, password + '\n', { flag: 'wx', mode: 0o600 })
      await run(initdb, [
        '-D', cluster, '-U', postgresUser, '-A', 'scram-sha-256',
        '--encoding=UTF8', '--locale=C', '--lc-messages=C', '--pwfile=' + passwordFile,
      ], options)
      await rename(cluster, data)
    } finally {
      const resolved = await realpath(temporary)
      if (dirname(resolved) !== await realpath(folder)) throw new Error('数据库临时目录不在预期位置。')
      await rm(resolved, { recursive: true, force: true })
    }
  }

  const stop = () => run(pgCtl, ['stop', '-D', data, '-m', 'fast', '-w', '-t', '10'], options)
  const status = await run(pgCtl, ['status', '-D', data], { ...options, allowed: [0, 3], stdio: 'ignore' })
  if (status === 0) await stop()

  const port = await availablePort()
  const databaseUrl = `postgresql://${postgresUser}:${password}@${host}:${port}/postgres`
  await run(pgCtl, [
    'start', '-D', data, '-w', '-t', '15',
    '-l', join(folder, 'postgres.log'), '-o', `-p ${port} -c listen_addresses=${host}`,
  ], options)

  try {
    const { Client } = await import('pg')
    const client = new Client({ connectionString: databaseUrl })
    try {
      await client.connect()
      await client.query(await readFile(join(root, 'lib', 'db', 'init.sql'), 'utf8'))
    } finally {
      await client.end()
    }
  } catch (error) {
    await stop()
    throw error
  }
  return { databaseUrl, stop }
}

async function installDependencies() {
  const lock = await readFile(join(root, 'pnpm-lock.yaml'))
  const digest = createHash('sha256').update(lock).digest('hex')
  const marker = join(root, 'node_modules', '.roll-call-lock')
  if (await exists(next) && await exists(marker) && await readFile(marker, 'utf8') === digest) return

  console.log('正在安装网站依赖，首次运行需要联网…')
  await run(process.env.ComSpec || 'cmd.exe', [
    '/d', '/c', 'npx.cmd --yes pnpm@12.3.4 install --frozen-lockfile',
  ])
  await writeFile(marker, digest)
}

async function waitForSite(url, child) {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (child.exitCode !== null || child.signalCode !== null) break
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) }).catch(() => null)
    if (response?.ok) return
    if (response?.status === 500) throw new Error('主页未能加载，请查看上方的数据库或网站日志。')
    await delay(250)
  }
  throw new Error('网站启动超时。')
}

async function main() {
  if (process.platform !== 'win32' || Number(process.versions.node.split('.')[0]) < 22) {
    throw new Error('此启动器需要 Windows 和 Node.js 22 或更新版本。')
  }

  const id = createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0, 12)
  const folder = join(process.env.LOCALAPPDATA, 'ClassroomRollCall', id)
  const lock = createServer((socket) => socket.destroy())
  try {
    await listen(lock, '\\\\.\\pipe\\classroom-roll-call-' + id)
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    console.log('课堂点名已在运行或启动中，请查看先前打开的启动窗口。')
    return
  }

  let database
  let site
  let terminal
  let shutDown
  const shutdown = new Promise((resolve) => { shutDown = resolve })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, shutDown)
  try {
    await installDependencies()
    const { default: nextEnv } = await import('@next/env')
    nextEnv.loadEnvConfig(root)

    const databaseUrl = process.env.DATABASE_URL
    const adminPassword = process.env.ADMIN_PASSWORD
    if (adminPassword && adminPassword.length < 4) throw new Error('ADMIN_PASSWORD 至少需要 4 个字符。')

    await mkdir(folder, { recursive: true })
    const settings = !databaseUrl || !adminPassword ? await localSettings(folder) : null
    const env = {
      ...process.env,
      NODE_ENV: 'production',
      NEXT_TELEMETRY_DISABLED: '1',
      ADMIN_PASSWORD: adminPassword || settings.adminPassword,
    }
    if (!(await exists(join(root, '.next', 'BUILD_ID')))) {
      console.log('正在构建课堂点名网站…')
      await run(process.execPath, [next, 'build'], { env })
    }

    if (!databaseUrl) database = await prepareLocalDatabase(folder, settings.databasePassword)
    env.DATABASE_URL = databaseUrl || database.databaseUrl

    const port = await availablePort(3000)
    const url = `http://localhost:${port}`
    site = spawn(process.execPath, [next, 'start', '--hostname', host, '--port', String(port)], {
      cwd: root, env, stdio: 'inherit', windowsHide: true,
    })
    const exited = new Promise((resolve, reject) => {
      site.once('error', reject)
      site.once('exit', (code, signal) => resolve({ code, signal }))
    })
    await Promise.race([waitForSite(url, site), exited.then(() => { throw new Error('网站进程提前退出。') })])
    console.log(`\n课堂点名 ${url}\n管理后台 ${url}/admin`)
    if (!adminPassword) console.log('本机后台密码 ' + settings.adminPassword)
    if (database) console.log('名单和次数保存在 ' + folder)

    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { stdio: 'ignore', windowsHide: true })
    browser.on('error', () => console.log('请用浏览器打开 ' + url))
    browser.unref()

    console.log('按回车停止网站。')
    terminal = createInterface({ input: process.stdin })
    terminal.once('line', shutDown)
    const result = await Promise.race([exited, shutdown])
    if (result?.code) throw new Error('网站进程提前退出。')
  } finally {
    terminal?.close()
    if (site && site.exitCode === null && site.signalCode === null) site.kill()
    try {
      await database?.stop()
    } finally {
      lock.close()
    }
  }
}

main().catch((error) => {
  console.error('\n启动失败：' + error.message)
  process.exitCode = 1
})
