/** `mdi-dice-d20` to `mdiDiceD20`, the name `@mdi/js` exports the icon under. */
export function mdiExportName(icon: string): string {
    return icon.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())
}
