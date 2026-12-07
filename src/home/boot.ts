import { createApp } from 'vue';
import '../index.css';
import App from './App.vue';
import { startRouter } from './lib/router';

startRouter();
createApp(App).mount('#root');
