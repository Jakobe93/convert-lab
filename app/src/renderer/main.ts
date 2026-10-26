import { mount } from 'svelte';
import './nxt-ui/nxt-ui.css';
import './nxt-ui/nxt-ui-tool.css';
import './app.css';
import App from './App.svelte';

const target = document.getElementById('app');

if (target) mount(App, { target });
