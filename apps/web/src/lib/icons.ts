import { defineComponent, h, type PropType } from 'vue'
import type { IconProps, IconSet } from 'vuetify'
import { mdi as svg } from 'vuetify/iconsets/mdi-svg'
import paths from 'virtual:icon-paths'
import { mdiExportName } from './mdi-name.js'

const props = {
    icon: null as unknown as PropType<IconProps['icon']>,
    tag: { type: null as unknown as PropType<IconProps['tag']>, required: true as const },
}

/**
 * The default icon set: draws `mdi-home` from its SVG path. The build only
 * ships the names written in src/ (vite-mdi-icons.ts), so one that comes from
 * elsewhere shows a question mark and an error rather than nothing.
 */
export const mdi: IconSet = {
    component: defineComponent({
        name: 'MdiIcon',
        props,
        setup: (props) => () => {
            const path = paths[mdiExportName(String(props.icon))]
            if (!path) console.error(`[icons] no such icon: "${props.icon}"`)
            return h(svg.component, {
                tag: props.tag,
                icon: path ?? paths[mdiExportName('mdi-help-circle-outline')],
            })
        },
    }),
}

/*!
 * Discord icon: Font Awesome Free 7.2.0 by @fontawesome - https://fontawesome.com
 * License - https://fontawesome.com/license/free (Icons: CC BY 4.0)
 * Copyright 2026 Fonticons, Inc.
 */
const BRANDS: Record<string, string> = {
    discord:
        'M492.5 69.8c-.2-.3-.4-.6-.8-.7-38.1-17.5-78.4-30-119.7-37.1-.4-.1-.8 0-1.1 .1s-.6 .4-.8 .8c-5.5 9.9-10.5 20.2-14.9 30.6-44.6-6.8-89.9-6.8-134.4 0-4.5-10.5-9.5-20.7-15.1-30.6-.2-.3-.5-.6-.8-.8s-.7-.2-1.1-.2c-41.3 7.1-81.6 19.6-119.7 37.1-.3 .1-.6 .4-.8 .7-76.2 113.8-97.1 224.9-86.9 334.5 0 .3 .1 .5 .2 .8s.3 .4 .5 .6c44.4 32.9 94 58 146.8 74.2 .4 .1 .8 .1 1.1 0s.7-.4 .9-.7c11.3-15.4 21.4-31.8 30-48.8 .1-.2 .2-.5 .2-.8s0-.5-.1-.8-.2-.5-.4-.6-.4-.3-.7-.4c-15.8-6.1-31.2-13.4-45.9-21.9-.3-.2-.5-.4-.7-.6s-.3-.6-.3-.9 0-.6 .2-.9 .3-.5 .6-.7c3.1-2.3 6.2-4.7 9.1-7.1 .3-.2 .6-.4 .9-.4s.7 0 1 .1c96.2 43.9 200.4 43.9 295.5 0 .3-.1 .7-.2 1-.2s.7 .2 .9 .4c2.9 2.4 6 4.9 9.1 7.2 .2 .2 .4 .4 .6 .7s.2 .6 .2 .9-.1 .6-.3 .9-.4 .5-.6 .6c-14.7 8.6-30 15.9-45.9 21.8-.2 .1-.5 .2-.7 .4s-.3 .4-.4 .7-.1 .5-.1 .8 .1 .5 .2 .8c8.8 17 18.8 33.3 30 48.8 .2 .3 .6 .6 .9 .7s.8 .1 1.1 0c52.9-16.2 102.6-41.3 147.1-74.2 .2-.2 .4-.4 .5-.6s.2-.5 .2-.8c12.3-126.8-20.5-236.9-86.9-334.5zm-302 267.7c-29 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2 0 32.7-23.4 59.2-52.8 59.2zm195.4 0c-29 0-52.8-26.6-52.8-59.2s23.4-59.2 52.8-59.2c29.7 0 53.3 26.8 52.8 59.2 0 32.7-23.2 59.2-52.8 59.2z',
}

/** Logos Material Design Icons does not have in the shape we want: `brand:discord`. */
export const brand: IconSet = {
    component: defineComponent({
        name: 'BrandIcon',
        props,
        setup: (props) => () => {
            const path = BRANDS[String(props.icon)]
            if (!path) {
                console.error(`[icons] no such brand: "${props.icon}"`)
                return h(mdi.component, { tag: props.tag, icon: 'mdi-help-circle-outline' })
            }
            return h(props.tag, [
                h(
                    'svg',
                    {
                        class: 'v-icon__svg',
                        viewBox: '0 0 576 512',
                        // Full height, so wider than the square Vuetify gives an icon.
                        style: { width: '1.125em', flexShrink: 0 },
                        'aria-hidden': 'true',
                    },
                    [h('path', { d: path })],
                ),
            ])
        },
    }),
}
