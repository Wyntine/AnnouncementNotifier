import { mount } from "svelte";
import App from "./App.svelte";
import { registerServiceWorker } from "./lib/pwa.ts";
import "./app.css";

const app = mount(App, { target: document.getElementById("app")! });

registerServiceWorker();

export default app;
