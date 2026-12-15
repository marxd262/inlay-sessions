// Inlay Sessions: every tool.
import "../shared/styles.css";
import { boot } from "../shell/boot";
import { notesTool } from "../tools/notes/tool";
import { vibratoTool } from "../tools/vibrato/tool";
import { bendsTool } from "../tools/bends/tool";
import { metronomeTool } from "../tools/metronome/tool";
import { timingTool } from "../tools/timing/tool";

void boot([notesTool, vibratoTool, bendsTool, metronomeTool, timingTool], { standalone: false, pwa: true });
