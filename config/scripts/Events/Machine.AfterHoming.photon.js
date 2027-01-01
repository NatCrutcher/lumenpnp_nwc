/*
 * Find Photon feeders after homing.
 *
 * OpenPnP does not save a Photon feeder's slot address, so after every start
 * each feeder shows "Slot: None" and counts as disabled until Find is clicked.
 * This does what the Find button does, for every Photon feeder in the config.
 *
 * It does not add unknown feeders; use Search in the Photon settings for that.
 * After moving or inserting a feeder, home again or click Find.
 */

var Logger = Java.type("org.pmw.tinylog.Logger");
var PhotonFeeder = Java.type("org.openpnp.machine.photon.PhotonFeeder");

for each (var feeder in machine.getFeeders()) {
    if (!(feeder instanceof PhotonFeeder) || feeder.getHardwareId() == null) {
        continue;
    }
    try {
        for (var i = 0; i < 2; i++) {          // one retry for a dropped reply
            feeder.findSlotAddress();
            if (feeder.getSlotAddress() != null) {
                feeder.queryFirmwareVersion();  // also initializes the feeder
                break;
            }
        }
        Logger.info("[photon] " + feeder.getName());
    }
    catch (e) {
        // Never rethrow: an exception here would fail homing.
        Logger.error("[photon] find failed (ignored): " + e);
    }
}
