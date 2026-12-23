export { glideApplyEase, glideReadEase } from "./ease";
export { glideCaptureAnim, glideApplyAnim } from "./anim";

/** Cheap round-trip used by the panel to confirm the host script loaded. */
export const glidePing = () => "ok";
