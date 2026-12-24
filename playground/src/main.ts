import { createApp } from 'vue'
import VueScheduler from '@vishwjeet/vue-scheduler'
import '@vishwjeet/vue-scheduler/style.css'
import './playground.css'
import App from './App.vue'

createApp(App).use(VueScheduler).mount('#app')
