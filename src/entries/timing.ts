// Inlay Timing Coach on its own: the same data as the toolkit, without its start page.
import "../shared/styles.css";
import { boot } from "../shell/boot";
import { timingTool } from "../tools/timing/tool";

void boot([timingTool], { standalone: true, pwa: false });
