import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'

const args = process.argv.slice(2)
const staged = args[0] === '--staged'
if (args.length > Number(staged)) {
  console.error('Usage: npm run security:check [-- --staged]')
  process.exit(2)
}

const scratch = mkdtempSync(join(tmpdir(), 'cockpit-security-'))
const splitPaths = (value) => value.split('\0').filter(Boolean)

function git(args, options = {}) {
  const result = spawnSync('git', args, { encoding: 'utf8', ...options })
  if (result.error || ![0, ...(options.input ? [1] : [])].includes(result.status)) {
    throw new Error('Git could not enumerate the scan scope.')
  }
  return result.stdout
}

function scan(root, label, args) {
  const report = join(scratch, 'findings.json')
  const flags = [
    ...args, '--config', join(root, '.gitleaks.toml'), '--no-banner', '--redact=100',
    '--ignore-gitleaks-allow', '--report-format', 'json', '--report-path', report,
  ]
  const options = { cwd: root, encoding: 'utf8' }
  let result = spawnSync('gitleaks', flags, options)
  if (result.error?.code === 'ENOENT') result = spawnSync(join(root, '.tools', 'gitleaks'), flags, options)
  if (result.error?.code === 'ENOENT') throw new Error('Install Gitleaks and make it available on PATH.')
  if (result.error || ![0, 1].includes(result.status)) throw new Error(`Gitleaks could not complete the ${label} scan.`)

  const findings = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : []
  if (existsSync(report)) rmSync(report)
  for (const { RuleID, StartLine, Commit } of findings) {
    // Filenames and diagnostic output can themselves contain private data.
    console.error(`${label}: ${RuleID} at line ${StartLine}${Commit ? ` (${Commit.slice(0, 12)})` : ''}.`)
  }
  if (result.status !== 0 || findings.length) throw new Error(`${label} scan blocked. Inspect the finding locally with Gitleaks redaction enabled.`)
  console.log(`${label}: passed.`)
}

function securityCheck() {
  const root = git(['rev-parse', '--show-toplevel']).trim()
  process.chdir(root)
  const tracked = splitPaths(git(staged
    ? ['diff', '--cached', '--name-only', '--diff-filter=ACMRT', '-z']
    : ['ls-files', '--cached', '-z']))
  const ignored = tracked.length
    ? splitPaths(git(['check-ignore', '--no-index', '--stdin', '-z'], { input: `${tracked.join('\0')}\0` }))
    : []
  if (ignored.length) throw new Error(`${ignored.length} indexed file(s) match the private-file ignore policy. Review the Git index locally.`)

  if (staged) {
    if (tracked.length) scan(root, 'Staged changes', ['git', '--staged', root])
    else console.log('No staged files to scan.')
    return
  }

  const paths = new Set([...tracked, ...splitPaths(git(['ls-files', '--others', '--exclude-standard', '-z']))])
  const snapshot = join(scratch, 'tree')
  mkdirSync(snapshot)
  for (const path of paths) {
    const source = resolve(root, path)
    const target = resolve(snapshot, path)
    if (relative(root, source).startsWith('..') || relative(snapshot, target).startsWith('..')) {
      throw new Error('A Git path resolved outside the scan scope.')
    }
    if (!existsSync(source)) continue
    const stat = lstatSync(source)
    if (!stat.isFile() && !stat.isSymbolicLink()) continue
    mkdirSync(dirname(target), { recursive: true })
    if (stat.isSymbolicLink()) writeFileSync(target, readlinkSync(source))
    else copyFileSync(source, target)
  }
  scan(root, 'Public working tree', ['dir', snapshot])
  if (git(['rev-list', '--all', '--count']).trim() === '0') console.log('Git history: no commits.')
  else scan(root, 'Git history', ['git', '--log-opts=--all', root])
}

try {
  securityCheck()
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Security scan failed.')
  process.exitCode = 1
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
