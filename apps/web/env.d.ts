/// <reference types="vite/client" />

declare module '*.vue' {
    import type { DefineComponent } from 'vue'
    const component: DefineComponent
    export default component
}

// vite-mdi-icons.ts
declare module 'virtual:icon-paths' {
    const paths: Record<string, string | undefined>
    export default paths
}

interface ImportMetaEnv {
    readonly VITE_API_URL?: string
    readonly VITE_SITE_URL: string
    readonly VITE_GIT_COMMIT_HASH: string
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}
