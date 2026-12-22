import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

// Execute na raiz do projeto, após assinar o APK definitivo.
const gradle = readFileSync('android/app/build.gradle', 'utf8')
const versionCode = Number(gradle.match(/versionCode\s+(\d+)/)?.[1])
const versionName = gradle.match(/versionName\s+"(\d+\.\d+\.\d+)"/)?.[1]
const file = process.argv[2]
if (!versionName || !versionCode || !file) {
  throw new Error('Confira a versão no Gradle e informe o caminho do APK assinado.')
}
const apk = readFileSync(file)
if (!apk.length || apk.length > 256 * 1024 * 1024 || apk.readUInt32LE() !== 0x04034b50) {
  throw new Error('Arquivo inválido ou maior que 256 MiB.')
}
const sha256 = createHash('sha256').update(apk).digest('hex')
const manifest = { versionCode, versionName, size: apk.length, sha256 }
writeFileSync('public/android-version.json', JSON.stringify(manifest, null, 2) + '\n')
console.log('Tag v' + versionName, 'Arquivo Nottai-' + versionCode + '.apk', sha256)
