// Inlay Notes on its own: the same data as the toolkit, without its start page.
import "../shared/styles.css";
import { boot } from "../shell/boot";
import { notesTool } from "../tools/notes/tool";

void boot([notesTool], { standalone: true, pwa: false });
