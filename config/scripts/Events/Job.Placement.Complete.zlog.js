/*
 * Placement Z log.
 *
 * Appends one row per completed placement to "<job name>.placement-z.csv" beside
 * the job file, with the board Z, part height and placement offsets that gave the
 * planned Z. Job.Placement.BeforeRetry.zlog.js runs this same file for a retry of
 * a stuck part, where the "attempt" global is set.
 *
 * Globals: job, part, nozzle, placement, boardLocation, placementLocationBase
 * (board and placement Z only: no part height, no offsets).
 * Needs a build with the placement offset, see docs/Placement-Offset.md.
 */

(function () {
    var Logger       = Java.type("org.pmw.tinylog.Logger");
    var LengthUnit   = Java.type("org.openpnp.model.LengthUnit");
    var File         = Java.type("java.io.File");
    var PrintWriter  = Java.type("java.io.PrintWriter");
    var FileWriter   = Java.type("java.io.FileWriter");
    var DateFormat   = Java.type("java.text.SimpleDateFormat");

    function mm(length) {
        return length.convertToUnits(LengthUnit.Millimeters).getValue();
    }
    function csv(value) {
        var text = String(value);
        return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }

    try {
        var isRetry = typeof attempt !== "undefined";
        var tip     = nozzle.getNozzleTip();
        var baseZ   = mm(placementLocationBase.getLengthZ());
        var height  = mm(part.getHeight());
        var machineOffset = mm(machine.getPlacementOffset());
        var tipAdjustment = (tip === null) ? 0 : mm(tip.getPlacementOffset());
        var plannedZ = baseZ + height + machineOffset + tipAdjustment;

        var jobFile = job.getFile();
        var file = (jobFile === null)
                ? new File(scripting.getScriptsDirectory().getParentFile(), "log/unsaved.placement-z.csv")
                : new File(jobFile.getParentFile(),
                        String(jobFile.getName()).replace(/(\.job)?\.xml$/, "") + ".placement-z.csv");

        var isNew = !file.exists();
        file.getParentFile().mkdirs();
        var out = new PrintWriter(new FileWriter(file, true));
        try {
            if (isNew) {
                out.println("time,event,attempt,board,placement,part,nozzle,tip,"
                        + "base_z,part_height,machine_offset,tip_adjustment,planned_z");
            }
            out.println([
                new DateFormat("yyyy-MM-dd HH:mm:ss").format(new java.util.Date()),
                isRetry ? "retry" : "complete",
                isRetry ? attempt : "",
                csv(boardLocation.getUniqueId()),
                csv(placement.getId()),
                csv(part.getId()),
                csv(nozzle.getName()),
                csv(tip === null ? "" : tip.getName()),
                baseZ.toFixed(4),
                height.toFixed(4),
                machineOffset.toFixed(4),
                tipAdjustment.toFixed(4),
                plannedZ.toFixed(4)
            ].join(","));
        }
        finally {
            out.close();
        }
    }
    catch (e) {
        // Never rethrow: a logging problem must not stop the job.
        Logger.error("[zlog] failed (ignored): " + e);
    }
})();
