import App from "./main.svelte";
import { initBolt } from "../lib/utils/bolt";
import { initTheme } from "../lib/theme";
import { mount } from "svelte";

initTheme();
initBolt(false);

mount(App, {
  target: document.getElementById("app")!,
});
