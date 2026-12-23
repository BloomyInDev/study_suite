import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'

// An event's day, week and hour are Europe/Paris ones, and these all answer in
// the process timezone or in UTC instead (see AGENTS.md, Time). Not type-aware,
// so it also catches the rare `Date` that is not an event's: say why on the line
// that disables it.
const dateBans = [
    {
        selector:
            'CallExpression[callee.property.name=/^(get|set)(UTC)?(FullYear|Month|Date|Day|Hours|Minutes|Seconds)$/]',
        message:
            'Date getters and setters read the process timezone or UTC. Use @studysuite/shared/time.',
    },
    {
        selector: "CallExpression[callee.property.name='getTimezoneOffset']",
        message: "The process timezone is not the planning's. Use @studysuite/shared/time.",
    },
    {
        selector: "CallExpression[callee.object.name='Date'][callee.property.name='UTC']",
        message: 'Date.UTC makes a wall-clock label, not an instant. Use parisDate().',
    },
    {
        selector: "NewExpression[callee.name='Date'][arguments.length>1]",
        message:
            'new Date(y, m, d, ...) reads its fields in the process timezone. Use parisDate().',
    },
]

// The icon fonts are gone, so an icon named by a string draws nothing, and
// typecheck accepts it.
const ICON_NAME = '/^\\s*(mdi-|fa:)/'
const iconMessage = 'An icon name draws nothing. Import the icon from @mdi/js.'
const iconBans = [
    { selector: `Literal[value=${ICON_NAME}]`, message: iconMessage },
    { selector: `TemplateElement[value.raw=${ICON_NAME}]`, message: iconMessage },
]
// A static attribute and plain text only exist in a Vue template.
const templateIconBans = [
    { selector: `VLiteral[value=${ICON_NAME}]`, message: iconMessage },
    { selector: `VText[value=${ICON_NAME}]`, message: iconMessage },
]

export default tseslint.config(
    js.configs.recommended,
    ...tseslint.configs.recommended,
    // `essential` only: the wider presets are about formatting, which is Prettier's.
    ...vue.configs['flat/essential'],
    {
        // data/ is the compose postgres volume: root-owned, so walking it fails
        // the whole run with EACCES.
        ignores: [
            '**/dist/**',
            '**/dist-server/**',
            '**/node_modules/**',
            '**/migrations/**',
            'data/**',
        ],
    },
    {
        files: ['**/*.vue'],
        languageOptions: { parserOptions: { parser: tseslint.parser } },
        // vue-tsc checks names, and knows the browser's globals.
        rules: { 'no-undef': 'off' },
    },
    {
        // French typography puts a non-breaking space in user-facing text.
        rules: { 'no-irregular-whitespace': ['error', { skipTemplates: true }] },
    },
    {
        files: ['**/*.{ts,vue}'],
        rules: {
            // The core rule reads scripts, the Vue one templates.
            'no-restricted-syntax': ['error', ...dateBans, ...iconBans],
            'vue/no-restricted-syntax': ['error', ...dateBans, ...iconBans, ...templateIconBans],
        },
    },
    {
        // The Paris calendar itself, and tests, do need the `Date` getters.
        files: ['packages/shared/src/time/**', '**/*.test.ts'],
        rules: { 'no-restricted-syntax': ['error', ...iconBans] },
    },
    {
        // The push service worker. It is plain JS — public/ is copied verbatim, so
        // it is never bundled — which means typescript-eslint's blanket `no-undef`
        // suppression does not cover it, and its one global is neither `window` nor
        // `process`.
        files: ['apps/web/public/sw.js'],
        languageOptions: { globals: { self: 'readonly' } },
    },
)
