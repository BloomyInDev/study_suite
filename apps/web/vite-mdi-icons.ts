import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import * as mdi from '@mdi/js'
import { mdiExportName } from './src/lib/mdi-name.js'

const VIRTUAL_ID = 'virtual:icon-paths'
const RESOLVED_ID = '\0' + VIRTUAL_ID
const ROOT = fileURLToPath(new URL('.', import.meta.url))

const paths = mdi as Record<string, string>

// Every token starting with "mdi-", except inside a module path such as
// vuetify/iconsets/mdi-svg. A trailing dash is kept: it marks a cut name.
const ICON_NAME = /(?<![\w/-])mdi-[\w-]*/g

/** The icons written in src/, keyed as `@mdi/js` exports them, and the bad names. */
function scanSource() {
    const icons: Record<string, string> = {}
    const errors: string[] = []
    for (const entry of readdirSync(join(ROOT, 'src'), { recursive: true, encoding: 'utf8' })) {
        if (!/\.(vue|ts)$/.test(entry)) continue
        const file = join('src', entry)
        const lines = readFileSync(join(ROOT, file), 'utf8').split('\n')
        lines.forEach((line, i) => {
            for (const [name] of line.matchAll(ICON_NAME)) {
                const key = mdiExportName(name)
                if (name.endsWith('-')) {
                    errors.push(
                        `${file}:${i + 1}: "${name}" is cut short, write icon names in full`,
                    )
                } else if (!paths[key]) {
                    errors.push(`${file}:${i + 1}: no such icon "${name}"`)
                } else {
                    icons[key] = paths[key]
                }
            }
        })
    }
    return { icons, errors }
}

/**
 * `virtual:icon-paths` holds the SVG path of each `mdi-*` name written in src/,
 * so the bundle carries those and not the 7,400 others. A build fails on an
 * unknown name, and on one put together at runtime, which it could not see.
 */
export function mdiIcons(): Plugin {
    let dev = false
    return {
        name: 'mdi-icons',
        configResolved(config) {
            dev = config.command === 'serve'
        },
        resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
        load(id) {
            if (id !== RESOLVED_ID) return
            // In dev every icon is there, so typing a new name needs no restart.
            if (dev) return `import * as mdi from '@mdi/js'\nexport default mdi`
            const { icons, errors } = scanSource()
            if (errors.length) this.error(`mdi icons:\n${errors.join('\n')}`)
            return `export default ${JSON.stringify(icons)}`
        },
    }
}
