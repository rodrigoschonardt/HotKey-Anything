import "./popup.css";
import { renderPopup } from "./app";

void renderPopup(document.getElementById("app")!, { close: () => window.close() });
