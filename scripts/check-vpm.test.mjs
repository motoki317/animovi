import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

const packageDir = 'unity/dev.toki317.animovi.perfect-sync'
const manifest = JSON.parse(readFileSync(`${packageDir}/package.json`))
const command = resolve('scripts/check-vpm.mjs')

test('release check rejects stale manifests, historical asset URLs and unrelated tags', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'vpm-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(join(cwd, packageDir), { recursive: true })
  mkdirSync(join(cwd, 'public'))
  writeFileSync(join(cwd, packageDir, 'package.json'), JSON.stringify(manifest))
  const listing = JSON.parse(readFileSync('public/vpm.json'))
  const versions = listing.packages[manifest.name].versions
  function run(tag) {
    writeFileSync(join(cwd, 'public/vpm.json'), JSON.stringify(listing))
    return spawnSync(process.execPath, [command, tag], { cwd, encoding: 'utf8' })
  }
  const tag = `perfect-sync-v${manifest.version}`
  assert.equal(run(tag).status, 0)
  assert.notEqual(run('unrelated-tag').status, 0)
  versions['0.0.0'] = { ...versions[manifest.version], version: '0.0.0' }
  assert.notEqual(run(tag).status, 0)
  delete versions['0.0.0']
  versions[manifest.version].displayName += ' (stale)'
  assert.notEqual(run(tag).status, 0)
})
