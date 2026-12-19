import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import DesignFlow from './DesignFlow.vue'
import RestPose from './RestPose.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('DesignFlow', DesignFlow)
    app.component('RestPose', RestPose)
  },
} satisfies Theme
