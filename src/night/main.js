import "./features.css";
import '@fontsource-variable/onest';
import '@fontsource-variable/golos-text';
import '@fontsource-variable/inter';
import '@fontsource-variable/lora';
import '@fontsource-variable/nunito';
import '@fontsource-variable/roboto-condensed';
import '@fontsource-variable/jetbrains-mono';
import '../styles.css';
import '../mobile.css';
import '../work.css';
import '../map/workspace.css';
import "./layout.css";
import "./finish.css";
import "./pilot-shell.css";
import "./pilot-design.css";
import { workspaceGenerationKey, isCurrentWorkspace, workspaceStorage, requestWorkspace } from "./storage.js";
import { startWorkspace } from "./controls.js";
import { mountWorkspace } from "./workspace-ui.js";

import "./form-validation.css";
import { installConstraintFeedback } from "./form-validation.js";

installConstraintFeedback(document);
startWorkspace({
  request: requestWorkspace,
  storage: workspaceStorage,
  current: isCurrentWorkspace,
  pointer: workspaceGenerationKey
}, mountWorkspace);
