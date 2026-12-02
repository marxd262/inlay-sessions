// Inlay Bend Coach on its own: the same data as the toolkit, without its start page.
import "../shared/styles.css";
import { boot } from "../shell/boot";
import { bendsTool } from "../tools/bends/tool";

void boot([bendsTool], { standalone: true, pwa: false });
