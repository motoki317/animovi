import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const json = path => JSON.parse(readFileSync(path, 'utf8'))
const manifest = json('unity/dev.toki317.animovi.perfect-sync/package.json')
const listing = json('public/vpm.json')
const tag = version => `perfect-sync-v${version}`
const filename = (name, version) => `${name}-${version}.zip`
const url = (name, version) =>
  `https://github.com/motoki317/animovi/releases/download/${tag(version)}/${filename(name, version)}`

const { name, version } = manifest
assert.deepEqual(listing.packages[name]?.versions[version], { ...manifest, url: url(name, version) },
  `Update public/vpm.json to match ${name}@${version}`)
for (const [id, { versions }] of Object.entries(listing.packages)) {
  for (const [v, entry] of Object.entries(versions)) {
    assert.equal(entry.url, url(id, v), `Incorrect asset URL for ${id}@${v}`)
  }
}
if (process.argv[2] !== undefined) assert.equal(process.argv[2], tag(version), 'Tag must match package version')
console.log(filename(name, version))
