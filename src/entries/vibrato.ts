// Inlay Vibrato Coach on its own: the same data as the toolkit, without its start page.
import "../shared/styles.css";
import { boot } from "../shell/boot";
import { vibratoTool } from "../tools/vibrato/tool";

void boot([vibratoTool], { standalone: true, pwa: false });
