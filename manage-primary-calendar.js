function managePrimaryCalender() {
  var calendarId = 'primary';
  var events = getEventsNextSevenDaysAdvancedPrimary(calendarId, 7);
 
  Logger.log("Number Events: " + events.length);

  processEventsPrimary(calendarId, events)
}

/**
 * Retrieves events using the Advanced Calendar Service.
 * @param {string} calendarId - The calendar's ID.
 * @param {number} numberOfDays - How many days ahead to look.
 * @returns {Array<Object>} Array of event objects.
 */
function getEventsNextSevenDaysAdvancedPrimary(calendarId, numberOfDays) {
  var timeZone = "America/New_York";

  // Get today's Eastern date as a string (yyyy-MM-dd) and build the midnight string.
  var todayEastern = Utilities.formatDate(new Date(), timeZone, "yyyy-MM-dd");
  var timeMin = todayEastern + "T00:00:00" + Utilities.formatDate(new Date(), timeZone, "XXX");

  // Calculate the future date (numberOfDays later) in Eastern time.
  var futureDate = new Date();
  futureDate.setDate(futureDate.getDate() + numberOfDays);
  var futureEastern = Utilities.formatDate(futureDate, timeZone, "yyyy-MM-dd");
  var timeMax = futureEastern + "T00:00:00" + Utilities.formatDate(futureDate, timeZone, "XXX");

  var optionalArgs = {
    timeMin: timeMin,
    timeMax: timeMax,
    singleEvents: true,
    orderBy: 'startTime'
  };

  var response = Calendar.Events.list(calendarId, optionalArgs);
  var events = response.items || [];

  Logger.log("Found " + events.length + " events between " + timeMin + " and " + timeMax);
  return events;
}


/**
 * Processes events by patching them with a new color and ensuring a list of desired guests is included.
 * If the event already has the desired color and all the desired guests, it skips patching.
 *
 * @param {string} calendarId - The calendar's ID.
 * @param {Array<Object>} events - Array of events from the Advanced Calendar Service.
 * @param {number|string} colorId - The color to set (e.g., 3 for purple).
 * @param {Array<string>} guests - An array of guest email addresses that must be included.
 */
function processEventsPrimary(calendarId, events) {
  events = events || [];
  var patchCount = 0;
  var myEmail = Session.getActiveUser().getEmail().toLowerCase();
  events.forEach(function (event) {
    if (patchCount >= 55) {
      Logger.log("Reached patch limit of 55. Stopping further patches.");
      return;
    }
    // Use the full event id so that only this occurrence is updated.
    var eventId = event.id;
    
    // Check if the event organizer's displayName is "Todoist".
    if (event.organizer && event.organizer.displayName === "Todoist") {
      // Fetch full event details to get attendees.
      var eventDetails;
      try {
        eventDetails = Calendar.Events.get(calendarId, eventId);
      } catch (e) {
        Logger.log("Error fetching event details for " + eventId + ": " + e.toString());
        return;
      }
      
    // Build payload to set color red (colorId "11") and accept invite.
    var desiredColor = 11;
    // Determine if a patch is needed by checking the current event details.
    var currentColor = eventDetails.colorId ? Number(eventDetails.colorId) : null;
    var myFound = false;
    var myResponse = null;
    for (var i = 0; i < eventDetails.attendees.length; i++) {
      if (eventDetails.attendees[i].email.toLowerCase() === myEmail) {
        myFound = true;
        myResponse = eventDetails.attendees[i].responseStatus;
        break;
      }
    }
    if (currentColor === desiredColor && myFound && myResponse === "accepted") {
      Logger.log("Skipping event " + eventId + " since color is already red and invite is accepted.");
      return;
    }
    
    // Otherwise, build the payload to update the event.
    var payload = { colorId: desiredColor };
    var attendees = eventDetails.attendees || [];
    var found = false;
    // Update the responseStatus for the active user.
    for (var i = 0; i < attendees.length; i++) {
      if (attendees[i].email.toLowerCase() === myEmail) {
        attendees[i].responseStatus = "accepted";
        found = true;
        break;
      }
    }
    if (!found) {
      attendees.push({ email: myEmail, responseStatus: "accepted" });
    }
    payload.attendees = attendees;
      
      try {
        var patchedEvent = Calendar.Events.patch(payload, calendarId, eventId);
        patchCount++;
        Logger.log("Successfully patched event: " + patchedEvent.id);
      } catch (err) {
        Logger.log("Error patching event " + eventId + ": " + err.toString());
      }
    }
  });
}