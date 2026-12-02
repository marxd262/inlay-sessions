// Inlay Metronome on its own: the same data as the toolkit, without its start page.
import "../shared/styles.css";
import { boot } from "../shell/boot";
import { metronomeTool } from "../tools/metronome/tool";

void boot([metronomeTool], { standalone: true, pwa: false });
