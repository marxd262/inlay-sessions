// Inlay Sessions: every tool.
import "../shared/styles.css";
import { boot } from "../shell/boot";
import { notesTool } from "../tools/notes/tool";

void boot([notesTool], { standalone: false, pwa: true });
