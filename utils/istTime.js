/**
 * LAVISH — Server-Side Timezone (Asia/Kolkata), Geofence & Currency Utilities
 */

const DEFAULT_TZ = "Asia/Kolkata";

function getIstParts(dateInput = new Date(), timeZone = DEFAULT_TZ) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    const fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: timeZone || DEFAULT_TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
        weekday: "long"
    });
    const parts = {};
    for (const p of fmt.formatToParts(d)) {
        parts[p.type] = p.value;
    }
    const hour = parts.hour === "24" ? "00" : parts.hour;
    return {
        year: Number(parts.year),
        month: Number(parts.month),
        day: Number(parts.day),
        hour: Number(hour),
        minute: Number(parts.minute),
        second: Number(parts.second),
        weekday: parts.weekday,
        dateStr: `${parts.year}-${parts.month}-${parts.day}`,
        timeStr: `${hour}:${parts.minute}:${parts.second}`
    };
}

function getIstDateString(dateInput = new Date(), timeZone = DEFAULT_TZ) {
    return getIstParts(dateInput, timeZone).dateStr;
}

/**
 * Haversine distance in meters between two WGS84 lat/lng coordinates.
 */
function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (Number(deg) * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2)
        + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
}

/**
 * Compare HH:MM[:SS] against configured shift start + grace minutes in business TZ.
 */
function isCheckInLate(checkInDate, shiftStartTime = "09:00:00", graceMinutes = 15, timeZone = DEFAULT_TZ) {
    const parts = getIstParts(checkInDate, timeZone);
    const [sh, sm] = String(shiftStartTime || "09:00:00").split(":").map(Number);
    const actualMins = parts.hour * 60 + parts.minute;
    const thresholdMins = (sh || 9) * 60 + (sm || 0) + Number(graceMinutes || 0);
    return actualMins > thresholdMins;
}

/**
 * Format Indian Rupees cleanly (e.g. ₹1,25,000.00).
 */
function formatInr(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(Number(amount || 0));
}

module.exports = {
    DEFAULT_TZ,
    getIstParts,
    getIstDateString,
    haversineDistanceMeters,
    isCheckInLate,
    formatInr
};
