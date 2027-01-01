/*
 * Placement Z log, for a retry of a stuck part. Fires before each retry, with the
 * lowered location and the "attempt" global. The work is done in the script below.
 */
try {
    load(new java.io.File(scripting.getEventsDirectory(), "Job.Placement.Complete.zlog.js").getPath());
}
catch (e) {
    Java.type("org.pmw.tinylog.Logger").error("[zlog] failed (ignored): " + e);
}
